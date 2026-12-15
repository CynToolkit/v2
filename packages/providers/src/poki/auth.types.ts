import type { ConnectionTestPrompt } from "@pipelab/shared";

export interface LoginToPokiOptions {
  thirdPartyPath?: string;
  account?: string;
  /**
   * Whether a terminal is driving the sign-in: it prints the link and accepts a pasted return URL.
   * Default `true`; the app passes `false`.
   */
  terminal?: boolean;
  /**
   * How to show the sign-in link to the person and get back the address the browser ends on, for
   * a host with a screen but no terminal. Pipelab then does not open a browser itself: the screen
   * that shows the link opens it on the device the person is using.
   */
  prompt?: ConnectionTestPrompt;
  signal?: AbortSignal;
}

export interface PokiLoginServer {
  port: number;
}
