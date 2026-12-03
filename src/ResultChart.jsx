import { useEffect, useRef, useState } from 'react';
import { init, use } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { cellText } from './results.js';

use([BarChart, LineChart, PieChart, GridComponent, TooltipComponent, CanvasRenderer]);

export default function ResultChart({ result }) {
  const numeric = result.columns.map((column, i) => ({ ...column, i })).filter(({ kind }) => kind !== 'other');
  const [type, setType] = useState('bar');
  const [metric, setMetric] = useState(numeric[0].i);
  const [category, setCategory] = useState(result.columns.findIndex(({ kind }) => kind === 'other'));
  const host = useRef(null);
  const chart = useRef(null);
  const values = result.rows.slice(0, 30).map((row, i) => ({
    name: category < 0 ? String(i + 1) : cellText(row[category]),
    value: row[metric] === null ? null : Number(row[metric]),
  }));
  const usable = values.some(({ value }) => value !== null && Number.isFinite(value)) &&
    values.every(({ value }) => value === null || (Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER)) &&
    (type !== 'pie' || (values.every(({ value }) => value !== null && value >= 0) && values.some(({ value }) => value > 0)));

  useEffect(() => {
    const instance = init(host.current);
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(host.current);
    return () => { observer.disconnect(); instance.dispose(); chart.current = null; };
  }, []);

  useEffect(() => {
    const axisStyle = { axisLabel: { color: '#a9bed0' }, axisLine: { lineStyle: { color: '#4c6680' } } };
    const common = {
      animation: false, color: ['#1caeff', '#ffbf00', '#15d657', '#ff8f38', '#91dcff'],
      tooltip: { renderMode: 'richText', trigger: type === 'pie' ? 'item' : 'axis', confine: true },
    };
    chart.current.setOption(!usable ? {} : type === 'pie'
      ? { ...common, series: [{ type, data: values, radius: ['35%', '68%'], label: { color: '#f8fafc' } }] }
      : {
        ...common, grid: { left: 12, right: 20, bottom: 16, top: 20, containLabel: true },
        xAxis: { ...axisStyle, type: 'category', data: values.map(({ name }) => name), axisLabel: { ...axisStyle.axisLabel, hideOverlap: true, width: 110, overflow: 'truncate' } },
        yAxis: { ...axisStyle, type: 'value', splitLine: { lineStyle: { color: '#284359' } } },
        series: [{ type, data: values.map(({ value }) => value), barMaxWidth: 48 }],
      }, { notMerge: true });
  });

  return <section className="chart-section" aria-label="Result visualization">
    <div className="chart-fields">
      <label>Chart type<select value={type} onChange={(event) => setType(event.target.value)}><option value="bar">Bar</option><option value="line">Line</option><option value="pie">Pie</option></select></label>
      <label>Category<select value={category} onChange={(event) => setCategory(Number(event.target.value))}><option value="-1">Row number</option>{result.columns.map((column, i) => <option value={i} key={i}>{column.name}</option>)}</select></label>
      <label>Value<select value={metric} onChange={(event) => setMetric(Number(event.target.value))}>{numeric.map(({ i, name }) => <option value={i} key={i}>{name}</option>)}</select></label>
    </div>
    {!usable && <p>Choose finite values within the chart’s numeric range. Pie charts also need nonnegative values and a positive total.</p>}
    {usable && result.rows.length > 30 && <p>Showing the first 30 captured rows.</p>}
    <div className="chart-host" ref={host} aria-hidden="true" style={{ visibility: usable ? 'visible' : 'hidden' }} />
  </section>;
}
