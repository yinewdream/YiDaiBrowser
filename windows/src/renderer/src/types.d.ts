import { YidaiAPI } from '@shared/types';

declare global {
  interface Window {
    yidai: YidaiAPI;
  }
}

export {};
