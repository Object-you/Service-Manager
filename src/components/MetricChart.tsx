interface MetricChartProps {
  values: number[];
  color: string;
}

function MetricChart({ values, color }: MetricChartProps) {
  const points = values
    .map((value, index) => `${(index / Math.max(values.length - 1, 1)) * 100},${32 - Math.min(value, 100) * 0.3}`)
    .join(" ");

  return (
    <svg className="metric-chart" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default MetricChart;
