const UNIT_LABELS = { Feet: 'ft', Metres: 'm' };

/** Compact `80 × 40 ft` label for one turf's dimensions. */
export function turfSizeLabel(size) {
  const length = Math.max(0, Math.floor(Number(size?.length)) || 0);
  const width = Math.max(0, Math.floor(Number(size?.width)) || 0);
  if (!length || !width) return '';
  const unit = UNIT_LABELS[size?.unit] || 'ft';
  return `${length} × ${width} ${unit}`;
}

/** Distinct size labels for a venue's turfs, in turf order. */
export function turfSizeSummary(turfs = []) {
  const labels = [];
  for (const turf of turfs || []) {
    const label = turfSizeLabel(turf?.size);
    if (label && !labels.includes(label)) labels.push(label);
  }
  return labels.join(' / ');
}
