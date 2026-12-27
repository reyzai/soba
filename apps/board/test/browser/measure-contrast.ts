import { onTestFinished } from 'vitest';

type Color = readonly [red: number, green: number, blue: number];

// The parts of sRGB and of WCAG 2 that make a luminance and a contrast.
const LARGEST_CHANNEL = 255;
const LINEAR_PART = { largest: 0.04045, slope: 12.92 };
const CURVE = { offset: 0.055, power: 2.4, scale: 1.055 };
const SHARES = { blue: 0.0722, green: 0.7152, red: 0.2126 };
const FLARE = 0.05;

function toLinear(channel: number): number {
  const value = channel / LARGEST_CHANNEL;

  return value <= LINEAR_PART.largest
    ? value / LINEAR_PART.slope
    : ((value + CURVE.offset) / CURVE.scale) ** CURVE.power;
}

function measureLuminance([red, green, blue]: Color): number {
  return SHARES.red * toLinear(red) + SHARES.green * toLinear(green) + SHARES.blue * toLinear(blue);
}

function createPixel(): OffscreenCanvasRenderingContext2D {
  const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });

  if (context === null) {
    throw new Error('The browser gives no canvas.');
  }

  return context;
}

export type MeasureContrast = (text: string, ground: readonly string[]) => number;

// Measures the contrast of a text on its ground, by the names of their CSS variables. The browser itself mixes
// a translucent colour with the one below it.
export function createContrastMeter(): MeasureContrast {
  const sample = document.createElement('i');
  const context = createPixel();

  document.body.append(sample);

  onTestFinished(() => {
    sample.remove();
  });

  function readMixedColor(layers: readonly string[]): Color {
    for (const layer of layers) {
      sample.style.color = `var(${layer})`;
      context.fillStyle = getComputedStyle(sample).color;
      context.fillRect(0, 0, 1, 1);
    }

    const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;

    return [red, green, blue];
  }

  return (text, ground) => {
    const luminances = [ground, [...ground, text]].map((layers) =>
      measureLuminance(readMixedColor(layers)),
    );

    return (Math.max(...luminances) + FLARE) / (Math.min(...luminances) + FLARE);
  };
}
