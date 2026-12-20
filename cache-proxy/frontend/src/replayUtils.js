export function buildRecommendationSentence(replay) {
  const { results, recommended, traceLength, capacity } = replay;
  const winner = results.find((r) => r.policy === recommended);
  if (!winner) return '';

  const others = results
    .filter((r) => r.policy !== recommended)
    .sort((a, b) => b.hitRate - a.hitRate);

  const runnerUp = others[0];
  const worst = others[others.length - 1];
  const winnerPct = (winner.hitRate * 100).toFixed(1);

  if (runnerUp && winner.hitRate === runnerUp.hitRate) {
    const diffWorst = ((winner.hitRate - worst.hitRate) * 100).toFixed(1);
    return (
      `On your recorded traffic (${traceLength.toLocaleString()} requests, capacity ${capacity}), ` +
      `${winner.policy.toUpperCase()} ties ${runnerUp.policy.toUpperCase()} at ${winnerPct}% hit rate ` +
      `with fewer evictions (${winner.evictions} vs ${runnerUp.evictions}) and beats ` +
      `${worst.policy.toUpperCase()} by ${diffWorst} percentage points.`
    );
  }

  const comparisons = others.map((other) => {
    const diffPts = ((winner.hitRate - other.hitRate) * 100).toFixed(1);
    return `${other.policy.toUpperCase()} by ${diffPts} percentage points`;
  });

  return (
    `On your recorded traffic (${traceLength.toLocaleString()} requests, capacity ${capacity}), ` +
    `${winner.policy.toUpperCase()} (${winnerPct}% hit rate) beats ${comparisons.join(' and ')}.`
  );
}
