// Boseong-eup, campus 491550810. Local origin 34.77110° N, 127.07854° E.
// Generalised footprint survey © OpenStreetMap contributors, ODbL 1.0.
// https://www.openstreetmap.org/copyright · ways 536846296–301 and 536849483.
// Scene units: 3 per metre, east to the right and south toward +Z.
export type XZ = [number, number];
export const world = (east: number, south: number): XZ => [
  300 + east * 3,
  300 + south * 3,
];
export const contour = (...points: XZ[]) => points.map(([e, s]) => world(e, s));
export const footprints = {
  main: contour([-26, -41.6], [10, -48.4], [13.5, -32.9], [-23, -26]),
  east: contour([10, -48.4], [61.9, -42.3], [60.1, -27.4], [13.5, -32.9]),
  gym: contour([-29.5, -19.3], [-7.9, -23.2], [-1.7, 11], [-23.3, 14.9]),
  rear: contour([-61.5, -73.8], [2.7, -74.8], [2.7, -63.8], [-61.5, -63.6]),
  west: contour([-75.3, -46.5], [-63.5, -52.1], [-47.8, -19.3], [-59.6, -13.7]),
};
export const heights = { main: 36, east: 36, gym: 38, rear: 31, west: 24 };
export const campusBorder = contour(
  [81, -57],
  [78, 25],
  [62, 46],
  [23.5, 89],
  [-58, 13],
  [-70, -2],
  [-80, -22],
  [-81, -42],
  [-78, -71],
  [-52, -89],
  [-35, -89],
  [6, -79],
  [7, -64],
);
export const field = contour(
  [2, -14],
  [59.5, -23.5],
  [64.4, 5.7],
  [64, 10],
  [61, 14],
  [56, 18],
  [21, 25],
  [14, 23],
  [10, 21],
  [7, 17],
);
// Proposed teaching plots along existing walks. They are never presented
// as six physically existing, cleared beds in the whole-school view.
// Each quadrilateral is indexed near-clockwise from its photo's upper left.
export const plots = [
  contour([1, -21], [11, -23], [12.5, -17.4], [2.2, -15.5]),
  contour([-35, 0], [-27.9, -1.5], [-26.2, 8], [-32, 9]),
  contour([-54, -41], [-47, -44], [-41, -31], [-48, -29]),
  contour([25, -30], [43, -28], [42.6, -23], [24, -21.5]),
  contour([60.9, -22.4], [65.8, -22.7], [67.3, -16.1], [62.2, -15.2]),
  contour([24, 28.4], [42, 25.3], [40, 32.6], [27, 35]),
];
export const treeFoot = world(0, -22.8);
export const markerFoot = world(63.3, -23.6);
export const boxOf = (pts: XZ[]): [number, number, number, number] => {
  const x = pts.map((p) => p[0]),
    z = pts.map((p) => p[1]);
  return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)];
};
export const blockKeys = Object.keys(footprints) as (keyof typeof footprints)[];

// Track and goals use one local axis, following the field's long side.
export const fieldAngle = -0.173;
export const fieldPoint = (across: number, along: number) =>
  world(
    32.4 + across * Math.cos(fieldAngle) - along * Math.sin(fieldAngle),
    1.9 + across * Math.sin(fieldAngle) + along * Math.cos(fieldAngle),
  );
export const goalBases: [XZ, XZ][] = [1, -1].map((sign) => [
  fieldPoint(sign * 20.6, -2.2),
  fieldPoint(sign * 20.6, 2.2),
]);
