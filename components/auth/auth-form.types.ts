export type AuthMode = "login" | "signup";
export type AuthMethod = "phone" | "email";
export type SocialProvider = "google" | "apple" | "facebook";

export type CoHostInvitationContact =
  | { channel: "email"; email: string }
  | { channel: "phone"; phone: string };

export interface AuthProviders {
  google?: boolean;
  apple?: boolean;
  facebook?: boolean;
  demoSocialEnabled?: boolean;
}
