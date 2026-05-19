/**
 * Shared Type Definitions for Color Grade Copy AI Platform
 */

export enum InputType {
  VIDEO = 'video',
  LINK = 'link',
  MOVIE = 'movie'
}

export interface ColorGradeParams {
  exposure: number;       // Exposure offset [-2.0, 2.0]
  contrast: number;       // Contrast pivot [-0.5, 0.5]
  saturation: number;     // Saturation adjustment [-1.0, 1.0]
  temperature: number;    // Warm/Cool Kelvin translation [-0.5, 0.5]
  tint: number;           // Green/Magenta shift [-0.5, 0.5]
  highlightsColor: [number, number, number]; // RGB highlights color tint [0, 1]
  shadowsColor: [number, number, number];    // RGB shadows color tint [0, 1]
  highlightsPivot: number; // Pivot threshold [0.5, 0.9]
  shadowsPivot: number;    // Pivot threshold [0.1, 0.5]
  gamma: [number, number, number];           // RGB gamma curve adjustment [0.5, 2.0]
  vibeDescription: string; // Dynamic aesthetic details analyzed by Gemini
}

export interface UserProfile {
  uid: string;
  email: string;
  credits: number;
  totalGenerated: number;
  createdAt: string;
}

export interface GeneratedLut {
  id: string;
  userId: string;
  title: string;
  inputType: InputType;
  inputValue: string;
  baseLutName?: string;
  parameters: ColorGradeParams;
  cubeContent: string;
  createdAt: string;
}

export interface UpgradePackage {
  id: string;
  name: string;
  price: number;
  credits: number;
  description: string;
}
