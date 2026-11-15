/**
 * @file DailyCheckShareCard.tsx
 * @input Daily-check month snapshots, paper layout and ink settings
 * @output Ten SVG share cards based on the v2/v4 paper habit references
 * @pos Component (ShareCard)
 * @updated 2026-11-15: Adds four v4 metric layouts for count, duration and time daily checks.
 * @updated 2026-11-15: Retains default Song typography and fixed paper grain.
 */
import React, { useId } from 'react';
import type { CheckItem } from '../../types';
import { formatDurationMinutes, getDailyCheckDisplayType, type DailyCheckCalendarPoint } from '../../utils/dailyCheckStatsUtils';
import { formatTimeValue } from '../../utils/autoCheckUtils';

export type DailyCheckShareLayout = 'orbit' | 'postage' | 'timeline' | 'ticket' | 'collage' | 'cyan' | 'focus' | 'trajectory' | 'fold' | 'numberCalendar';
export const DAILY_CHECK_METRIC_LAYOUTS: DailyCheckShareLayout[] = ['focus', 'trajectory', 'fold', 'numberCalendar'];
export const canUseDailyCheckMetricLayouts = (item: CheckItem): boolean => {
  const type = getDailyCheckDisplayType(item);
  return type === 'count' || type === 'duration' || type === 'time';
};
export const DAILY_CHECK_SHARE_LAYOUTS = [
  { id: 'orbit', name: '环形打卡' },
  { id: 'postage', name: '邮票集册' },
  { id: 'timeline', name: '周记时间轴' },
  { id: 'ticket', name: '打卡入场券' },
  { id: 'collage', name: '纸片拼贴' },
  { id: 'cyan', name: '蓝晒底片' },
  { id: 'focus', name: '专注时长' },
  { id: 'trajectory', name: '时刻轨迹' },
  { id: 'fold', name: '时刻折页' },
  { id: 'numberCalendar', name: '数字印章月历' }
] satisfies { id: DailyCheckShareLayout; name: string }[];
export const DAILY_CHECK_SHARE_INKS = [
  { name: '群青蓝', color: '#31528A' },
  { name: '朱砂红', color: '#985746' },
  { name: '苔藓绿', color: '#5D7563' },
  { name: '石墨灰', color: '#48515A' }
];

const PAPER = '#F8F7F2';
const TEXT = '#303733';
const MUTED = '#8D928D';
const PALE = '#F4F2E7';
export const DAILY_CHECK_SHARE_FONT_FAMILY = '"Noto Serif SC", "Source Han Serif SC", "Source Han Serif CN", "Songti SC", "STSong", "SimSun", "Microsoft YaHei", serif';
const MONO = `"Courier New", ${DAILY_CHECK_SHARE_FONT_FAMILY}`;
const pad = (value: number) => String(value).padStart(2, '0');
const random = (initial: number) => {
  let seed = initial;
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
};

const Text = ({ x, y, children, size = 14, fill = TEXT, family = DAILY_CHECK_SHARE_FONT_FAMILY, anchor, weight = 400, spacing }: {
  x: number; y: number; children: React.ReactNode; size?: number; fill?: string;
  family?: string; anchor?: 'middle' | 'end'; weight?: number; spacing?: number;
}) => <text x={x} y={y} fontFamily={family} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={weight} letterSpacing={spacing}>{children}</text>;
const Rule = ({ x = 43, y, end = 447, color = '#D3D5CF', dashed = false }: {
  x?: number; y: number; end?: number; color?: string; dashed?: boolean;
}) => <line x1={x} y1={y} x2={end} y2={y} stroke={color} strokeWidth={1} strokeDasharray={dashed ? '4 6' : undefined} />;

const Stamp = ({ x, y, radius, day, ink, roughness, prefix }: {
  x: number; y: number; radius: number; day: number; ink: string; roughness: number; prefix: string;
}) => {
  const rng = random(day * 718 + 4832);
  const rough = roughness / 100;
  const outline = Array.from({ length: 72 }, (_, index) => {
    const angle = Math.PI * 2 * index / 72;
    const distance = radius * (1 + (rng() - 0.5) * (0.02 + rough * 0.08));
    return `${index ? 'L' : 'M'}${(x + Math.cos(angle) * distance).toFixed(2)} ${(y + Math.sin(angle) * distance).toFixed(2)}`;
  }).join(' ') + ' Z';
  const id = `${prefix}-stamp-${day}`;
  return <g>
    <defs><mask id={id} maskUnits="userSpaceOnUse" x={x - radius - 4} y={y - radius - 4} width={radius * 2 + 8} height={radius * 2 + 8}>
      <path d={outline} fill="white" />
      {Array.from({ length: Math.round(rough * 245) }, (_, index) => {
        const angle = rng() * Math.PI * 2;
        const distance = Math.sqrt(rng()) * radius * 0.96;
        return <circle key={index} cx={x + Math.cos(angle) * distance} cy={y + Math.sin(angle) * distance}
          r={0.12 + Math.pow(rng(), 2.2) * (0.32 + rough * 0.55)} fill="black" opacity={0.48 + rng() * 0.52} />;
      })}
    </mask></defs>
    <rect x={x - radius - 3} y={y - radius - 3} width={radius * 2 + 6} height={radius * 2 + 6} fill={ink} mask={`url(#${id})`} opacity={0.97} />
    {Array.from({ length: Math.round(rough * 12) }, (_, index) => {
      const angle = rng() * Math.PI * 2;
      const distance = radius * (0.99 + rng() * 0.14);
      return <circle key={index} cx={x + Math.cos(angle) * distance} cy={y + Math.sin(angle) * distance}
        r={0.2 + rng() * 0.62} fill={ink} opacity={0.18 + rng() * 0.47} />;
    })}
  </g>;
};

interface DailyCheckShareCardProps {
  item: CheckItem;
  month: Date;
  history: DailyCheckCalendarPoint[];
  layout: DailyCheckShareLayout;
  ink: string;
  roughness?: number;
}

export const DailyCheckShareCard: React.FC<DailyCheckShareCardProps> = ({ item, month, history, layout, ink, roughness = 72 }) => {
  const prefix = useId().replace(/:/g, '');
  const days = history.filter(point => point.inMonth);
  const weeks = Array.from({ length: Math.ceil(history.length / 7) }, (_, index) => history.slice(index * 7, index * 7 + 7).filter(point => point.inMonth));
  const completed = days.filter(point => point.isCompleted).length;
  const total = days.length;
  const rate = total ? Math.round(completed / total * 100) : 0;
  const characters = Array.from(item.content);
  const title = characters.length > 13 ? `${characters.slice(0, 12).join('')}…` : item.content;
  const titleSize = characters.length > 9 ? 25 : characters.length > 7 ? 32 : 42;
  const metricType = getDailyCheckDisplayType(item);
  const metricPoints = days.filter(point => point.value !== null);
  const metricValues = metricPoints.map(point => point.value as number);
  const metricLabel = metricType === 'duration' ? 'FOCUS TIME' : metricType === 'time' ? 'TIME OF DAY' : 'DAILY COUNT';
  const formatMetric = (value: number | null): string => {
    if (value === null) return '—';
    if (metricType === 'duration') return formatDurationMinutes(value);
    if (metricType === 'time') return formatTimeValue(Math.round(value));
    return String(Math.round(value));
  };
  const metricTotal = metricValues.reduce((sum, value) => sum + value, 0);
  const metricMean = metricValues.length ? metricTotal / metricValues.length : null;
  const sortedMetrics = [...metricValues].sort((first, second) => first - second);
  const metricMedian = sortedMetrics.length
    ? sortedMetrics.length % 2
      ? sortedMetrics[Math.floor(sortedMetrics.length / 2)]
      : (sortedMetrics[sortedMetrics.length / 2 - 1] + sortedMetrics[sortedMetrics.length / 2]) / 2
    : null;
  const metricMin = metricValues.length ? Math.min(...metricValues) : 0;
  const metricMax = metricValues.length ? Math.max(...metricValues) : 1;
  const year = month.getFullYear();
  const monthNumber = pad(month.getMonth() + 1);
  const rng = random(32912);
  const barcodeRandom = random(25);
  const mark = (point: DailyCheckCalendarPoint, x: number, y: number, radius: number, color = ink, outline = '#D1D4CC') => (
    <g data-day={point.date.getDate()} data-completed={point.isCompleted}>
      <title>{point.dateLabel} · {point.isCompleted ? '已完成' : point.hasRecord ? '未完成' : '无记录'}</title>
      {point.isCompleted ? <Stamp x={x} y={y} radius={radius} day={point.date.getDate()} ink={color} roughness={roughness} prefix={prefix} />
        : <circle cx={x} cy={y} r={radius - 1} fill="none" stroke={outline} strokeWidth={1.1} />}
    </g>
  );

  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 490 640" width="490" height="640"
    role="img" aria-label={`${item.content} ${year}.${monthNumber} ${DAILY_CHECK_SHARE_LAYOUTS.find(entry => entry.id === layout)?.name}`}
    style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 13 }}>
    <rect width={490} height={640} rx={17} fill={layout === 'cyan' ? ink : PAPER} />
    {Array.from({ length: 710 }, (_, index) => <circle key={index} cx={12 + rng() * 466} cy={12 + rng() * 616}
      r={0.12 + rng() * 0.55} fill={layout === 'cyan' ? '#F7F4E6' : '#73766D'} opacity={(0.018 + rng() * 0.085) * 0.45} />)}
    {layout === 'orbit' && <>
      <Text x={43} y={62} size={10} fill={MUTED} family={MONO} spacing={1.6}>LUMOSTIME</Text>
      <Text x={43} y={120} size={titleSize} weight={700}>{title}</Text>
      <Text x={447} y={92} size={13} fill={MUTED} family={MONO} anchor="end" spacing={1.3}>{year}</Text>
      <Text x={447} y={122} size={15} fill={ink} family={MONO} anchor="end">{monthNumber} / {pad(total)}</Text><Rule y={151} />
      <circle cx={245} cy={348} r={144} fill="none" stroke="#D7D9D1" strokeDasharray="1.4 6.8" />
      <circle cx={245} cy={348} r={117} fill="none" stroke="#E2E3DD" strokeWidth={0.8} />
      <circle cx={245} cy={348} r={96} fill="none" stroke="#EAEAE4" />
      {days.map((point, index) => {
        const angle = -Math.PI / 2 + 2 * Math.PI * index / total;
        const day = point.date.getDate();
        return <g key={day}>{mark(point, 245 + Math.cos(angle) * 144, 348 + Math.sin(angle) * 144, 11.1)}
          {(day % 5 === 0 || day === 1) && <Text x={245 + Math.cos(angle) * 171} y={352 + Math.sin(angle) * 171} size={10} fill="#A1A69D" family={MONO} anchor="middle">{pad(day)}</Text>}
        </g>;
      })}
      <Text x={245} y={315} size={11} fill="#9CA197" anchor="middle" family={MONO} spacing={2}>TOTAL DAYS</Text>
      <Text x={245} y={396} size={85} fill={ink} anchor="middle" family={MONO} weight={700} spacing={-4}>{pad(completed)}</Text>
      <Text x={245} y={424} size={11} fill="#91978D" anchor="middle" family={MONO} spacing={1}>/ {total} COMPLETED</Text><Rule y={550} />
      <Text x={43} y={584} size={11} fill="#8D938B" family={MONO} spacing={0.6}>EVERY DAY HAS ITS ORBIT.</Text>
      <Text x={447} y={584} size={21} fill={ink} family={MONO} weight={700} anchor="end">{rate}%</Text>
      <Text x={44} y={615} size={9} fill="#B0B4AD" family={MONO} spacing={1}>PERSONAL ARCHIVE · SERIES 005</Text>
    </>}
    {layout === 'postage' && <>
      <Text x={45} y={65} size={10} fill={MUTED} family={MONO} spacing={1}>LUMOSTIME</Text>
      <Text x={45} y={123} size={titleSize} weight={700}>{title}</Text>
      <Text x={450} y={125} size={65} fill={ink} family={MONO} anchor="end" weight={700}>{monthNumber}</Text><Rule x={45} end={445} y={148} color="#C9CDC3" />
      <Text x={47} y={172} size={9} fill="#949B91" family={MONO} spacing={1}>COLLECT ONE STAMP FOR EACH FINISHED DAY</Text>
      {Array.from({ length: 36 }, (_, index) => {
        const x = 45 + index % 6 * 68.5;
        const y = 189 + Math.floor(index / 6) * 59;
        const point = days[index];
        return <g key={index}>
          <rect x={x + 2} y={y + 1} width={57.5} height={51} rx={point ? 1 : 2} fill={point ? '#F6F6F0' : 'none'} stroke={point ? '#BFC8BC' : '#ECEDE8'} strokeDasharray={point ? '3 2' : '2 5'} />
          {point && <><rect x={x + 6} y={y + 5} width={49.5} height={43} fill="none" stroke="#E0E4DA" strokeWidth={0.8} />
            {mark(point, x + 30, y + 21, 11.4)}
            <Text x={x + 30} y={y + 44} size={9} fill={point.isCompleted ? ink : '#A9AEA5'} anchor="middle" family={MONO} weight={point.isCompleted ? 600 : 400}>{pad(point.date.getDate())}</Text></>}
        </g>;
      })}
      <Rule x={45} end={445} y={564} color="#CACEC7" /><Text x={45} y={590} size={10} fill="#969B93" family={MONO} spacing={1.4}>STAMP COLLECTION</Text>
      <Text x={446} y={590} size={18} fill={ink} anchor="end" family={MONO} weight={700}>{completed} / {total}</Text>
      <Text x={45} y={618} size={9} fill="#A7ABA3" family={MONO} spacing={1}>ISSUED {year}.{monthNumber} · NO. 006</Text>
    </>}
    {layout === 'timeline' && <>
      <Text x={45} y={67} size={10} fill={MUTED} family={MONO} spacing={1.1}>LUMOSTIME</Text>
      <Text x={45} y={124} size={titleSize} weight={700}>{title}</Text>
      <Text x={448} y={120} size={14} fill={MUTED} family={MONO} anchor="end">{year} / {monthNumber}</Text><Rule y={155} />
      <line x1={79} y1={204} x2={79} y2={204 + (weeks.length - 1) * (weeks.length === 6 ? 61 : 71)} stroke="#C2C9BE" strokeWidth={2} />
      {weeks.map((week, index) => {
        const y = 204 + index * (weeks.length === 6 ? 61 : 71);
        const done = week.filter(point => point.isCompleted).length;
        return <g key={index}>
          <circle cx={79} cy={y} r={7} fill={PAPER} stroke={done ? ink : '#B6BDB3'} strokeWidth={2} />
          {done > 0 && <circle cx={79} cy={y} r={2.8} fill={ink} />}
          <Text x={43} y={y + 4} size={12} fill="#8A9286" anchor="end" family={MONO}>{pad(index + 1)}</Text>
          <Text x={110} y={y - 11} size={15} family={MONO} weight={700} spacing={0.2}>WEEK {pad(index + 1)}</Text>
          <Text x={110} y={y + 13} size={10} fill="#959C90" family={MONO}>{pad(week[0].date.getDate())}—{pad(week[week.length - 1].date.getDate())} / {done} DONE</Text>
          <Rule x={245} end={449} y={y + 22} color="#E1E4DD" />
          {week.map((point, dayIndex) => <React.Fragment key={point.date.getDate()}>{mark(point, 263 + dayIndex * 28.6, y - 5, 9.8)}</React.Fragment>)}
        </g>;
      })}
      <Rule y={570} /><Text x={45} y={605} size={10} fill="#939991" family={MONO} spacing={0.4}>A RECORD OF SMALL, ORDINARY EFFORTS.</Text>
      <Text x={447} y={605} size={13} fill={ink} anchor="end" family={MONO} weight={700}>{pad(completed)} / {pad(total)}</Text>
    </>}
    {layout === 'ticket' && <>
      <rect x={28} y={37} width={434} height={566} rx={7} fill="none" stroke="#B9BEB5" />
      <rect x={29} y={38} width={432} height={171} rx={5} fill={ink} />
      <Text x={56} y={72} size={10} fill="#E2E9F0" family={MONO} spacing={1.4}>LUMOSTIME</Text>
      <Text x={54} y={124} size={titleSize} fill="#F7F6F0" weight={700}>{title}</Text>
      <Text x={56} y={172} size={13} fill="#E1E7EF" family={MONO} spacing={1}>{year} / {monthNumber}</Text>
      <Text x={440} y={174} size={83} fill="#FAF7E9" family={MONO} weight={700} anchor="end">{pad(completed)}</Text>
      <Text x={437} y={194} size={10} fill="#E2E7EC" family={MONO} anchor="end" spacing={1.3}>VISITS</Text><Rule x={51} end={436} y={245} color="#C5CAC1" dashed />
      <circle cx={29} cy={245} r={11} fill="#EAE9E4" /><circle cx={461} cy={245} r={11} fill="#EAE9E4" />
      <Text x={56} y={281} size={11} fill="#92988F" family={MONO} spacing={1.5}>A MONTH OF SHOWING UP</Text>
      <Text x={57} y={325} size={39} fill={ink} family={MONO} weight={700}>{rate}%</Text>
      <Text x={438} y={314} size={10} fill="#92988F" family={MONO} anchor="end" spacing={0.7}>NO EXCUSES. JUST DAYS.</Text>
      <Text x={438} y={336} size={10} fill="#92988F" family={MONO} anchor="end">{pad(total)} DAYS / {pad(completed)} PUNCHED</Text>
      {days.map((point, index) => {
        const x = 62 + index % 11 * 36;
        const y = 385 + Math.floor(index / 11) * 46;
        return <g key={index}>{mark(point, x, y, 10.7)}<Text x={x} y={y + 24} size={8} fill="#A3A9A0" family={MONO} anchor="middle">{pad(point.date.getDate())}</Text></g>;
      })}
      <Rule x={53} end={438} y={521} color="#C7CCC3" dashed /><Text x={55} y={548} size={10} fill="#828B7F" family={MONO} spacing={0.7}>TICKET № 0008</Text>
      {Array.from({ length: 42 }, (_, index) => <rect key={index} x={55 + index * 6} y={561} width={barcodeRandom() > 0.52 ? 3 : 1.2} height={20 + barcodeRandom() * 15} fill={TEXT} opacity={0.65} />)}
      <Text x={437} y={582} size={11} fill={ink} family={MONO} anchor="end" weight={700}>KEEP THIS</Text>
      <Text x={437} y={596} size={9} fill="#8F968D" family={MONO} anchor="end">LITTLE MOMENT</Text>
    </>}
    {layout === 'collage' && <>
      <Text x={47} y={65} size={10} fill={MUTED} family={MONO} spacing={1.3}>LUMOSTIME</Text>
      <Text x={46} y={115} size={titleSize} weight={700}>{title}</Text>
      <Text x={448} y={112} size={13} fill={MUTED} family={MONO} anchor="end">{year}.{monthNumber}</Text><Rule x={45} end={445} y={144} />
      <Text x={46} y={164} size={10} fill="#A2A79F" family={MONO} spacing={1}>THREE FRAGMENTS / ONE MONTH</Text>
      {[
        { x: 48, y: 187, w: 227, h: 204, angle: -4.7, days: days.slice(0, 10), label: '01 / EARLY DAYS', color: '#F1F0E9' },
        { x: 239, y: 211, w: 200, h: 195, angle: 5, days: days.slice(10, 20), label: '02 / IN BETWEEN', color: '#EEEFE8' },
        { x: 80, y: 398, w: 348, h: 167, angle: -2.2, days: days.slice(20), label: '03 / KEEP GOING', color: '#F4F3EC' }
      ].map((fragment, index) => {
        const columns = index === 2 ? 6 : 5;
        return <g key={index} transform={`rotate(${fragment.angle} ${fragment.x + fragment.w / 2} ${fragment.y + fragment.h / 2})`}>
          <rect x={fragment.x + 5} y={fragment.y + 7} width={fragment.w} height={fragment.h} fill="#DADCD4" rx={3} opacity={0.47} />
          <rect x={fragment.x} y={fragment.y} width={fragment.w} height={fragment.h} fill={fragment.color} rx={3} stroke="#D3D7CD" strokeWidth={0.8} />
          <rect x={fragment.x + fragment.w / 2 - 17} y={fragment.y - 6} width={34} height={15} fill="#E1DCCD" rx={1} opacity={0.72} />
          <Text x={fragment.x + 17} y={fragment.y + 28} size={10} fill="#7B837A" family={MONO} weight={700} spacing={0.5}>{fragment.label}</Text>
          <Rule x={fragment.x + 16} end={fragment.x + fragment.w - 16} y={fragment.y + 39} color="#CDD3C8" />
          {fragment.days.map((point, dayIndex) => {
            const x = fragment.x + 18 + dayIndex % columns * (fragment.w - (index === 0 ? 70 : 36)) / (columns - 1);
            const y = fragment.y + (index === 2 ? 70 : 80) + Math.floor(dayIndex / columns) * (index === 2 ? 56 : 59);
            return <g key={dayIndex}>{mark(point, x, y, 10.2)}<Text x={x} y={y + 23} size={9} fill="#8F968C" anchor="middle" family={MONO}>{pad(point.date.getDate())}</Text></g>;
          })}
        </g>;
      })}
      <Text x={45} y={604} size={10} fill="#8E978C" family={MONO} spacing={0.5}>COLLECT YOUR DAYS, NOT YOUR PERFECTION.</Text>
      <Text x={447} y={625} size={13} fill={ink} family={MONO} anchor="end" weight={700}>{pad(completed)} / {pad(total)}</Text>
    </>}
    {layout === 'cyan' && <>
      <Text x={44} y={62} size={10} fill="#C6D5E2" family={MONO} spacing={1.6}>LUMOSTIME</Text>
      <Text x={43} y={116} size={titleSize} fill={PALE} weight={700}>{title}</Text>
      <Text x={447} y={117} size={15} fill="#C6D5E2" anchor="end" family={MONO}>{year} · {monthNumber}</Text><Rule y={152} color="#C6D5E2" />
      <Text x={46} y={180} size={10} fill="#A9BDD0" family={MONO} spacing={1.2}>DAY NUMBER</Text>
      <Text x={440} y={180} size={10} fill="#A9BDD0" family={MONO} anchor="end" spacing={0.9}>INK / LIGHT / TIME</Text>
      {days.map((point, index) => {
        const x = 75 + index % 5 * 84.5;
        const y = 213 + Math.floor(index / 5) * 48;
        return <g key={index}>{mark(point, x, y, 13.3, PALE, '#A9BDD0')}
          <Text x={x + 22} y={y + 4} size={10} fill={point.isCompleted ? PALE : '#A9BDD0'} family={MONO} weight={point.isCompleted ? 700 : 400}>{pad(point.date.getDate())}</Text>
        </g>;
      })}
      <Rule y={555} color="#C6D5E2" /><Text x={44} y={583} size={11} fill="#C6D5E2" family={MONO} spacing={1.3}>DAYS IN LIGHT</Text>
      <Text x={447} y={593} size={26} fill={PALE} family={MONO} weight={700} anchor="end">{pad(completed)} / {pad(total)}</Text>
      <Text x={44} y={619} size={9} fill="#A9BDD0" family={MONO} spacing={1}>ARCHIVED ON BLUE / NO.010</Text>
    </>}
    {layout === 'focus' && <>
      <Text x={43} y={62} size={10} fill={MUTED} family={MONO} spacing={1.5}>LUMOSTIME</Text>
      <Text x={43} y={119} size={titleSize} weight={700}>{title}</Text>
      <Text x={447} y={116} size={14} fill={MUTED} family={MONO} anchor="end">{year} / {monthNumber}</Text><Rule y={151} />
      <Text x={44} y={187} size={10} fill="#979D95" family={MONO} spacing={1.5}>{metricLabel} / {metricPoints.length} DAYS</Text>
      <Text x={447} y={190} size={24} fill={ink} family={MONO} anchor="end" weight={700}>{metricType === 'time' ? formatMetric(metricMedian) : formatMetric(metricTotal)}</Text>
      {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((label, column) => <Text key={label} x={71 + column * 58} y={226} size={8} fill="#A2A89F" family={MONO} anchor="middle">{label}</Text>)}
      {days.map((point, index) => {
        const firstDay = days[0]?.date.getDay() ?? 1;
        const offset = firstDay === 0 ? 6 : firstDay - 1;
        const cell = offset + index;
        const x = 45 + cell % 7 * 58;
        const y = 239 + Math.floor(cell / 7) * 49;
        const value = point.value;
        return <g key={point.date.getDate()} data-day={point.date.getDate()} data-value={value ?? ''}>
          <title>{point.dateLabel} · {formatMetric(value)}</title>
          <rect x={x} y={y} width={52} height={44} rx={3} fill={value !== null ? '#F1F0E9' : PAPER} stroke={value !== null ? '#C9CEC4' : '#DEE1D9'} strokeWidth={0.8} />
          <Text x={x + 6} y={y + 12} size={8} fill="#9EA49B" family={MONO}>{pad(point.date.getDate())}</Text>
          <Text x={x + 26} y={y + 31} size={value === null ? 10 : 9} fill={value === null ? '#C0C4BC' : ink} family={MONO} anchor="middle" weight={value === null ? 400 : 700}>{formatMetric(value)}</Text>
        </g>;
      })}
      <Rule y={548} /><Text x={44} y={580} size={10} fill="#969D92" family={MONO} spacing={0.8}>{metricType === 'time' ? 'MEDIAN / RECORDED TIME' : 'TOTAL / RECORDED VALUES'}</Text>
      <Text x={447} y={585} size={17} fill={ink} family={MONO} anchor="end" weight={700}>{metricType === 'time' ? formatMetric(metricMedian) : formatMetric(metricTotal)}</Text>
      <Text x={44} y={614} size={9} fill="#AAB0A7" family={MONO} spacing={0.6}>月度指标记录</Text>
    </>}
    {layout === 'trajectory' && <>
      <Text x={43} y={62} size={10} fill={MUTED} family={MONO} spacing={1.5}>LUMOSTIME</Text>
      <Text x={43} y={119} size={titleSize} weight={700}>{title}</Text>
      <Text x={447} y={116} size={14} fill={MUTED} family={MONO} anchor="end">{year} / {monthNumber}</Text><Rule y={151} />
      <Text x={43} y={186} size={10} fill="#949B91" family={MONO} spacing={1.3}>{metricLabel} / WEEKLY DISTRIBUTION</Text>
      <Text x={447} y={190} size={22} fill={ink} family={MONO} anchor="end" weight={700}>{metricType === 'time' ? formatMetric(metricMedian) : formatMetric(metricMean)}</Text>
      {weeks.map((week, weekIndex) => {
        const y = 247 + weekIndex * 48;
        const weekValues = week.map(point => point.value).filter((value): value is number => value !== null);
        const weekSummary = metricType === 'duration' || metricType === 'count'
          ? weekValues.reduce((sum, value) => sum + value, 0)
          : weekValues.length ? weekValues.reduce((sum, value) => sum + value, 0) / weekValues.length : null;
        return <g key={weekIndex}>
          <Text x={43} y={y + 4} size={10} fill="#7E867C" family={MONO} weight={700}>W{pad(weekIndex + 1)}</Text>
          <Rule x={94} end={447} y={y - 1} color="#D4D9D0" />
          {week.map((point, dayIndex) => {
            const value = point.value;
            if (value === null) return null;
            const x = 120 + dayIndex * 43;
            const valueOffset = metricMax === metricMin ? 8 : (value - metricMin) / (metricMax - metricMin) * 14;
            const pointY = y + 11 - valueOffset;
            return <g key={point.date.getDate()} data-day={point.date.getDate()} data-value={value}>
              <title>{point.dateLabel} · {formatMetric(value)}</title>
              <Stamp x={x} y={pointY} radius={6.5} day={point.date.getDate()} ink={ink} roughness={roughness} prefix={prefix} />
              <Text x={x} y={y + 26} size={7} fill={ink} family={MONO} anchor="middle">{formatMetric(value)}</Text>
              <Text x={x} y={y + 37} size={7} fill="#8E958D" family={MONO} anchor="middle">{pad(point.date.getDate())}</Text>
            </g>;
          })}
          <Text x={447} y={y + 28} size={8} fill="#969D92" family={MONO} anchor="end">{weekSummary === null ? '—' : formatMetric(weekSummary)}</Text>
        </g>;
      })}
      <Rule y={552} /><Text x={44} y={583} size={10} fill="#969D92" family={MONO} spacing={0.8}>RANGE / {formatMetric(metricMin)} — {formatMetric(metricMax)}</Text>
      <Text x={447} y={586} size={14} fill={ink} family={MONO} anchor="end" weight={700}>{metricPoints.length} RECORDS</Text>
      <Text x={44} y={614} size={9} fill="#AAB0A7" family={MONO} spacing={0.6}>月度指标记录</Text>
    </>}
    {layout === 'fold' && <>
      <Text x={43} y={62} size={10} fill={MUTED} family={MONO} spacing={1.5}>LUMOSTIME</Text>
      <Text x={43} y={119} size={titleSize} weight={700}>{title}</Text>
      <Text x={447} y={116} size={14} fill={MUTED} family={MONO} anchor="end">{year} / {monthNumber}</Text><Rule y={151} />
      <Text x={44} y={190} size={10} fill="#969D93" family={MONO} spacing={1.4}>{metricLabel}</Text>
      <Text x={447} y={192} size={16} fill={ink} family={MONO} anchor="end" weight={700}>{metricType === 'time' ? formatMetric(metricMedian) : formatMetric(metricTotal)}</Text><Rule y={205} />
      {days.map((point, index) => {
        const column = Math.floor(index / 8);
        const row = index % 8;
        const x = 45 + column * 101;
        const y = 220 + row * 40;
        return <g key={point.date.getDate()} data-day={point.date.getDate()} data-value={point.value ?? ''}>
          <rect x={x} y={y} width={96} height={34} rx={2} fill={point.value !== null ? '#F1F0E9' : PAPER} stroke={point.value !== null ? '#D1D7CC' : '#E3E5DE'} strokeWidth={0.8} />
          <Text x={x + 8} y={y + 21} size={10} fill="#9DA49A" family={MONO}>{pad(point.date.getDate())}</Text>
          <Text x={x + 89} y={y + 22} size={point.value !== null && formatMetric(point.value).length > 7 ? 9 : 12} fill={point.value === null ? '#C0C4BC' : ink} family={MONO} anchor="end" weight={point.value === null ? 400 : 700}>{formatMetric(point.value)}</Text>
        </g>;
      })}
      <Rule y={555} /><Text x={44} y={585} size={11} fill="#919A8F" family={MONO}>{metricPoints.length} / {total} DAYS</Text>
      <Text x={447} y={585} size={10} fill={ink} family={MONO} anchor="end">{metricType === 'time' ? 'MEDIAN TIME' : metricType === 'duration' ? 'TOTAL DURATION' : 'TOTAL COUNT'}</Text>
      <Text x={44} y={613} size={9} fill="#A7ADA4" family={MONO} spacing={0.7}>月度指标记录</Text>
    </>}
    {layout === 'numberCalendar' && <>
      <Text x={43} y={62} size={10} fill={MUTED} family={MONO} spacing={1.5}>LUMOSTIME</Text>
      <Text x={43} y={119} size={titleSize} weight={700}>{title}</Text>
      <Text x={447} y={116} size={14} fill={MUTED} family={MONO} anchor="end">{year} / {monthNumber}</Text><Rule y={151} />
      <Text x={43} y={188} size={10} fill="#949C91" family={MONO} spacing={1.5}>{metricLabel} / {metricPoints.length} DAYS</Text>
      <Text x={447} y={195} size={25} fill={ink} family={MONO} anchor="end" weight={700}>{metricType === 'time' ? formatMetric(metricMedian) : formatMetric(metricTotal)}</Text><Rule y={216} />
      {['一', '二', '三', '四', '五', '六', '日'].map((label, column) => <Text key={label} x={72 + column * 57} y={239} size={10} fill="#A0A59D" anchor="middle">{label}</Text>)}
      {days.map((point, index) => {
        const firstDay = days[0]?.date.getDay() ?? 1;
        const offset = firstDay === 0 ? 6 : firstDay - 1;
        const cell = offset + index;
        const x = 72 + cell % 7 * 57;
        const y = 272 + Math.floor(cell / 7) * 47;
        const value = point.value;
        const label = formatMetric(value);
        return <g key={point.date.getDate()} data-day={point.date.getDate()} data-value={value ?? ''}>
          <title>{point.dateLabel} · {label}</title>
          {value !== null
            ? <><Stamp x={x} y={y} radius={17} day={point.date.getDate()} ink={ink} roughness={roughness} prefix={prefix} />
              <Text x={x} y={y + 3} size={label.length > 6 ? 6 : label.length > 4 ? 7 : 10} fill={PALE} family={MONO} anchor="middle" weight={700}>{label}</Text></>
            : <circle cx={x} cy={y} r={16} fill="none" stroke="#D8DCD4" strokeWidth={1} />}
          <Text x={x} y={y + 28} size={8} fill="#A2A79F" family={MONO} anchor="middle">{pad(point.date.getDate())}</Text>
        </g>;
      })}
      <Rule y={553} /><Text x={43} y={586} size={11} fill="#939A91" family={MONO}>{metricPoints.length} RECORDED DAYS</Text>
      <Text x={447} y={588} size={14} fill={ink} family={MONO} anchor="end" weight={700}>{metricType === 'time' ? 'MEDIAN' : 'TOTAL'} / {formatMetric(metricType === 'time' ? metricMedian : metricTotal)}</Text>
      <Text x={44} y={613} size={9} fill="#A8ADA5" family={MONO} spacing={0.7}>月度指标记录</Text>
    </>}
  </svg>;
};
