interface AppColor {
  // Null leaves the app in the greys of macOS.
  readonly hue: number | null;
  readonly label: string;
}

// The colours to start from. The slider of the hue gives each one between them.
export const APP_COLORS: readonly AppColor[] = [
  { hue: null, label: 'Neutral' },
  { hue: 255, label: 'Blue' },
  { hue: 300, label: 'Purple' },
  { hue: 350, label: 'Pink' },
  { hue: 25, label: 'Red' },
  { hue: 55, label: 'Orange' },
  { hue: 90, label: 'Yellow' },
  { hue: 150, label: 'Green' },
  { hue: 195, label: 'Teal' },
];
