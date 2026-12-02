const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

/**
 * Compute White's bar percentage (0-100) from Stockfish analysis.
 * analysis.cp and analysis.mate are already normalized to White's perspective.
 */
function getWhitePercentage(analysis) {
  if (!analysis) return 50;

  if (analysis.mate !== null && analysis.mate !== undefined) {
    if (analysis.mate === 0) {
      return analysis.turn === 'b' ? 100 : 0;
    }
    return analysis.mate > 0 ? 100 : 0;
  }

  if (typeof analysis.cp === 'number') {
    const winChance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * analysis.cp)) - 1);
    return clamp(winChance, 4, 96);
  }

  return 50;
}

function formatCompactEval(analysis) {
  if (!analysis) return '0.0';
  if (analysis.mate !== null && analysis.mate !== undefined) {
    if (analysis.mate === 0) return 'M0';
    return `M${Math.abs(analysis.mate)}`;
  }
  if (typeof analysis.cp === 'number') {
    const absPawns = Math.abs(analysis.cp) / 100;
    if (absPawns >= 10) return absPawns.toFixed(0);
    return absPawns.toFixed(1);
  }
  return '0.0';
}

const EvalBar = ({ analysis, playerColor = 'white', analyzing = false }) => {
  const whitePercent = getWhitePercentage(analysis);
  const blackPercent = 100 - whitePercent;
  const whiteAhead = whitePercent >= 50;
  const label = formatCompactEval(analysis);
  const isFlipped = playerColor === 'black';

  // When playing White, Black sits on top & White sits on bottom.
  // When playing Black, White sits on top & Black sits on bottom.
  const topIsWhite = isFlipped;
  const topPercent = topIsWhite ? whitePercent : blackPercent;
  const bottomPercent = topIsWhite ? blackPercent : whitePercent;

  const showLabelOnWhite = whiteAhead;

  return (
    <div
      className="relative flex flex-col w-6 sm:w-8 h-[328px] min-[501px]:h-[408px] md:h-[648px] rounded-lg overflow-hidden border-2 border-[hsl(var(--color-border))] bg-zinc-900 shadow-lg select-none shrink-0"
      title={analysis ? `Evaluation: ${analysis.evalText}` : 'Evaluation: 0.00'}
    >
      {/* Top half */}
      <div
        className={`w-full transition-all duration-500 ease-out flex justify-center ${
          topIsWhite ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-900 text-zinc-100'
        }`}
        style={{ height: `${topPercent}%` }}
      >
        {(topIsWhite ? showLabelOnWhite : !showLabelOnWhite) && (
          <span className="mt-1.5 text-[10px] font-bold tracking-tight tabular-nums">
            {label}
          </span>
        )}
      </div>

      {/* Bottom half */}
      <div
        className={`w-full transition-all duration-500 ease-out flex items-end justify-center ${
          topIsWhite ? 'bg-zinc-900 text-zinc-100' : 'bg-zinc-100 text-zinc-900'
        }`}
        style={{ height: `${bottomPercent}%` }}
      >
        {(topIsWhite ? !showLabelOnWhite : showLabelOnWhite) && (
          <span className="mb-1.5 text-[10px] font-bold tracking-tight tabular-nums">
            {label}
          </span>
        )}
      </div>

      {/* Center 0.00 tick */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-amber-400/50" />

      {analyzing && (
        <div className="pointer-events-none absolute inset-x-0 top-1 flex justify-center">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
        </div>
      )}
    </div>
  );
};

export default EvalBar;
