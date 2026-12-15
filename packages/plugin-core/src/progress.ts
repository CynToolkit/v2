/** Tells when a percentage reaches a new multiple of `step`, so a log gets a line per 10%. */
export const createPercentMilestones = (step = 10) => {
  let last = -1;
  return (percent: number): boolean => {
    const milestone = Math.floor(percent / step) * step;
    if (milestone <= last) return false;
    last = milestone;
    return true;
  };
};
