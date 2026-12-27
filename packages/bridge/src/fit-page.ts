export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly height: number;
  readonly width: number;
}

// How a page shows as a whole, in the middle of a place of another size.
export interface PageFit extends Point {
  readonly scale: number;
}

export function fitPage(page: Size, place: Size): PageFit {
  const scale = Math.min(place.width / page.width, place.height / page.height);

  return {
    scale,
    x: (place.width - page.width * scale) / 2,
    y: (place.height - page.height * scale) / 2,
  };
}
