import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

@MainActor
final class OAuthService: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var currentSession: ASWebAuthenticationSession?

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.first?.windows.first(where: { $0.isKeyWindow }) ?? ASPresentationAnchor()
    }

    private func randomBase64URL(_ count: Int = 32) -> String {
        var bytes = [UInt8](repeating: 0, count: count)
        _ = SecRandomCopyBytes(kSecRandomDefault, count, &bytes)
        return Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private func sha256Base64URL(_ input: String) -> String {
        let hash = SHA256.hash(data: Data(input.utf8))
        return Data(hash).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    func loginDiscord(config: OAuthConfig) async throws -> (providerID: String, username: String, displayName: String, avatarURL: String?) {
        let rawClientID = config.discordClientID.trimmingCharacters(in: .whitespacesAndNewlines)
        let clientID = rawClientID.isEmpty ? OAuthConfig.defaultDiscordClientID : rawClientID
        let clientSecret = config.discordClientSecret.trimmingCharacters(in: .whitespacesAndNewlines)
        let useImplicit = clientSecret.isEmpty

        let state = randomBase64URL(24)
        var comps = URLComponents(string: "https://discord.com/oauth2/authorize")!
        comps.queryItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "redirect_uri", value: OAuthConfig.discordRedirectURI),
            URLQueryItem(name: "response_type", value: useImplicit ? "token" : "code"),
            URLQueryItem(name: "scope", value: "identify"),
            URLQueryItem(name: "state", value: state)
        ]

        let callbackURL = try await startAuthSession(url: comps.url!, callbackScheme: "yidaibrowser")

        let accessToken: String
        if useImplicit {
            let fragment = callbackURL.fragment ?? ""
            let fragComps = URLComponents(string: "https://local.invalid?\(fragment)")
            let returnedState = fragComps?.queryItems?.first(where: { $0.name == "state" })?.value
            guard returnedState == state,
                  let token = fragComps?.queryItems?.first(where: { $0.name == "access_token" })?.value,
                  !token.isEmpty else {
                throw NSError(domain: "YiDaiOAuth", code: 2, userInfo: [NSLocalizedDescriptionKey: "Discord 授權驗證失敗或已取消。"])
            }
            accessToken = token
        } else {
            let cbComps = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)
            let returnedState = cbComps?.queryItems?.first(where: { $0.name == "state" })?.value
            guard returnedState == state,
                  let code = cbComps?.queryItems?.first(where: { $0.name == "code" })?.value else {
                throw NSError(domain: "YiDaiOAuth", code: 2, userInfo: [NSLocalizedDescriptionKey: "Discord 授權驗證失敗或已取消。"])
            }

            var tokenReq = URLRequest(url: URL(string: "https://discord.com/api/oauth2/token")!)
            tokenReq.httpMethod = "POST"
            tokenReq.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
            var bodyComps = URLComponents()
            bodyComps.queryItems = [
                URLQueryItem(name: "client_id", value: clientID),
                URLQueryItem(name: "client_secret", value: clientSecret),
                URLQueryItem(name: "grant_type", value: "authorization_code"),
                URLQueryItem(name: "code", value: code),
                URLQueryItem(name: "redirect_uri", value: OAuthConfig.discordRedirectURI)
            ]
            tokenReq.httpBody = bodyComps.percentEncodedQuery?.data(using: .utf8)

            let (tokenData, tokenResp) = try await URLSession.shared.data(for: tokenReq)
            guard let httpResp = tokenResp as? HTTPURLResponse, httpResp.statusCode == 200,
                  let tokenObj = try? JSONSerialization.jsonObject(with: tokenData) as? [String: Any],
                  let exchanged = tokenObj["access_token"] as? String else {
                throw NSError(domain: "YiDaiOAuth", code: 3, userInfo: [NSLocalizedDescriptionKey: "Discord Token 交換失敗，請確認 Redirect URI 與金鑰設定。"])
            }
            accessToken = exchanged
        }

        var meReq = URLRequest(url: URL(string: "https://discord.com/api/users/@me")!)
        meReq.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        let (meData, _) = try await URLSession.shared.data(for: meReq)
        guard let meObj = try? JSONSerialization.jsonObject(with: meData) as? [String: Any],
              let id = meObj["id"] as? String,
              let username = meObj["username"] as? String else {
            throw NSError(domain: "YiDaiOAuth", code: 4, userInfo: [NSLocalizedDescriptionKey: "無法讀取 Discord 使用者資訊。"])
        }

        let displayName = (meObj["global_name"] as? String) ?? username
        let avatarHash = meObj["avatar"] as? String
        let avatarURL = avatarHash.map { "https://cdn.discordapp.com/avatars/\(id)/\($0).png?size=128" }
        return (id, username, displayName, avatarURL)
    }

    func loginGoogle(config: OAuthConfig) async throws -> (providerID: String, username: String, displayName: String, avatarURL: String?) {
        let clientID = config.googleClientID.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clientID.isEmpty else {
            throw NSError(domain: "YiDaiOAuth", code: 10, userInfo: [
                NSLocalizedDescriptionKey: "尚未設定 Google OAuth2 Client ID，請先至「OAuth2 設定」填入。"
            ])
        }

        let state = randomBase64URL(24)
        let verifier = randomBase64URL(32)
        let challenge = sha256Base64URL(verifier)

        var comps = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        comps.queryItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "redirect_uri", value: OAuthConfig.googleRedirectURI),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid profile"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256")
        ]

        let callbackURL = try await startAuthSession(url: comps.url!, callbackScheme: "yidaibrowser")
        let cbComps = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)
        guard cbComps?.queryItems?.first(where: { $0.name == "state" })?.value == state,
              let code = cbComps?.queryItems?.first(where: { $0.name == "code" })?.value else {
            throw NSError(domain: "YiDaiOAuth", code: 11, userInfo: [NSLocalizedDescriptionKey: "Google 授權驗證失敗或已取消。"])
        }

        var tokenReq = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        tokenReq.httpMethod = "POST"
        tokenReq.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var bodyItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "code", value: code),
            URLQueryItem(name: "code_verifier", value: verifier),
            URLQueryItem(name: "grant_type", value: "authorization_code"),
            URLQueryItem(name: "redirect_uri", value: OAuthConfig.googleRedirectURI)
        ]
        if !config.googleClientSecret.isEmpty {
            bodyItems.append(URLQueryItem(name: "client_secret", value: config.googleClientSecret))
        }
        var bodyComps = URLComponents()
        bodyComps.queryItems = bodyItems
        tokenReq.httpBody = bodyComps.percentEncodedQuery?.data(using: .utf8)

        let (tokenData, tokenResp) = try await URLSession.shared.data(for: tokenReq)
        guard let httpResp = tokenResp as? HTTPURLResponse, httpResp.statusCode == 200,
              let tokenObj = try? JSONSerialization.jsonObject(with: tokenData) as? [String: Any],
              let accessToken = tokenObj["access_token"] as? String else {
            throw NSError(domain: "YiDaiOAuth", code: 12, userInfo: [NSLocalizedDescriptionKey: "Google Token 交換失敗。"])
        }

        var meReq = URLRequest(url: URL(string: "https://www.googleapis.com/oauth2/v3/userinfo")!)
        meReq.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        let (meData, _) = try await URLSession.shared.data(for: meReq)
        guard let meObj = try? JSONSerialization.jsonObject(with: meData) as? [String: Any],
              let sub = meObj["sub"] as? String else {
            throw NSError(domain: "YiDaiOAuth", code: 13, userInfo: [NSLocalizedDescriptionKey: "無法讀取 Google 使用者資訊。"])
        }

        let name = (meObj["name"] as? String) ?? "Google 使用者"
        let picture = meObj["picture"] as? String
        return (sub, name, name, picture)
    }

    private func startAuthSession(url: URL, callbackScheme: String) async throws -> URL {
        try await withCheckedThrowingContinuation { continuation in
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: callbackScheme) { callbackURL, error in
                self.currentSession = nil
                if let error {
                    continuation.resume(throwing: error)
                } else if let callbackURL {
                    continuation.resume(returning: callbackURL)
                } else {
                    continuation.resume(throwing: NSError(domain: "YiDaiOAuth", code: 99, userInfo: [NSLocalizedDescriptionKey: "未收到授權回呼網址。"]))
                }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.currentSession = session
            session.start()
        }
    }
}
