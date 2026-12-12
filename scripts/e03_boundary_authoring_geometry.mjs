// Display/source mapping for the local E03 boundary-authoring aid.
// Coordinates stay in the 1672x941 source-art plane; these helpers do not
// assign walkable, obstacle, clearance, or approval semantics.

const finitePositive = (value, name) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be positive`);
  return value;
};

export function imageFitTransform(sourceWidth, sourceHeight, viewportRect, fit = 'contain') {
  finitePositive(sourceWidth, 'sourceWidth');
  finitePositive(sourceHeight, 'sourceHeight');
  const left = Number(viewportRect?.left ?? 0);
  const top = Number(viewportRect?.top ?? 0);
  const width = finitePositive(Number(viewportRect?.width), 'viewport width');
  const height = finitePositive(Number(viewportRect?.height), 'viewport height');
  if (!Number.isFinite(left) || !Number.isFinite(top)) {
    throw new TypeError('viewport origin must be finite');
  }
  if (!['contain', 'cover'].includes(fit)) throw new RangeError('fit must be contain or cover');

  const scale = fit === 'contain'
    ? Math.min(width / sourceWidth, height / sourceHeight)
    : Math.max(width / sourceWidth, height / sourceHeight);
  const imageWidth = sourceWidth * scale;
  const imageHeight = sourceHeight * scale;
  const imageRect = {
    left: left + (width - imageWidth) / 2,
    top: top + (height - imageHeight) / 2,
    width: imageWidth,
    height: imageHeight
  };
  return {
    source: {width: sourceWidth, height: sourceHeight},
    viewportRect: {left, top, width, height},
    imageRect,
    scale,
    fit
  };
}

export function sourceToDisplay(sourcePoint, transform) {
  if (!Array.isArray(sourcePoint) || sourcePoint.length !== 2 ||
      !sourcePoint.every(Number.isFinite)) throw new TypeError('sourcePoint must be [x, y]');
  return [
    transform.imageRect.left + sourcePoint[0] * transform.scale,
    transform.imageRect.top + sourcePoint[1] * transform.scale
  ];
}

export function displayToSource(displayPoint, transform) {
  if (!Array.isArray(displayPoint) || displayPoint.length !== 2 ||
      !displayPoint.every(Number.isFinite)) throw new TypeError('displayPoint must be [x, y]');
  const [x, y] = displayPoint;
  const view = transform.viewportRect;
  if (x < view.left || x > view.left + view.width ||
      y < view.top || y > view.top + view.height) return null;
  if (transform.fit === 'contain') {
    const image = transform.imageRect;
    if (x < image.left || x > image.left + image.width ||
        y < image.top || y > image.top + image.height) return null;
  }
  return [
    (x - transform.imageRect.left) / transform.scale,
    (y - transform.imageRect.top) / transform.scale
  ];
}
