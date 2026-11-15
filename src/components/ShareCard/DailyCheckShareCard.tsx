/**
 * @file DailyCheckShareCard.tsx
 * @input Daily-check month snapshots, paper layout and ink settings
 * @output Four SVG share cards based on the paper habit card reference
 * @pos Component (ShareCard)
 * @updated 2026-11-15: Adds stamp, metric ledger, weekly attendance and monthly receipt layouts.
 * @updated 2026-11-15: Uses the app's default Song typeface with fixed paper grain.
 */
import React, { useId } from 'react';
import type { CheckItem } from '../../types';
import { formatTimeValue } from '../../utils/autoCheckUtils';
import { formatDurationMinutes, getDailyCheckDisplayType, type DailyCheckCalendarPoint } from '../../utils/dailyCheckStatsUtils';

export type DailyCheckShareLayout = 'stamp' | 'ledger' | 'punch' | 'receipt';
export const DAILY_CHECK_SHARE_LAYOUTS = [
  { id: 'stamp', name: '印章月历' },
  { id: 'ledger', name: '时间档案' },
  { id: 'punch', name: '周次考勤卡' },
  { id: 'receipt', name: '月度统计票据' }
] satisfies { id: DailyCheckShareLayout; name: string }[];
export const DAILY_CHECK_SHARE_INKS = [
  { name: '群青蓝', color: '#31528A' },
  { name: '朱砂红', color: '#985746' },
  { name: '苔藓绿', color: '#5D7563' },
  { name: '石墨灰', color: '#48515A' }
];

export const canShareDailyCheckLedger = (item: CheckItem): boolean => {
  const type = getDailyCheckDisplayType(item);
  return item.type === 'auto' && (type === 'duration' || type === 'time');
};

const PAPER = '#F8F7F2';
const TEXT = '#303733';
const MUTED = '#8D928D';
const RULE = '#D3D5CF';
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
const Rule = ({ x = 43, y, end = 447, color = RULE, dashed = false }: {
  x?: number; y: number; end?: number; color?: string; dashed?: boolean;
}) => <line x1={x} y1={y} x2={end} y2={y} stroke={color} strokeWidth={1} strokeDasharray={dashed ? '3 5' : undefined} />;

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
  createdAt: Date;
}

export const DailyCheckShareCard: React.FC<DailyCheckShareCardProps> = ({
  item, month, history, layout, ink, roughness = 72, createdAt
}) => {
  const prefix = useId().replace(/:/g, '');
  const days = history.filter(point => point.inMonth);
  const weeks = Array.from({ length: Math.ceil(history.length / 7) }, (_, index) => history.slice(index * 7, index * 7 + 7).filter(point => point.inMonth));
  const completed = days.filter(point => point.isCompleted).length;
  const total = days.length;
  const type = getDailyCheckDisplayType(item);
  const titleSize = Array.from(item.content).length > 9 ? 25 : Array.from(item.content).length > 6 ? 31 : 42;
  const rng = random(32912);
  const monthLabel = `${month.getFullYear()}.${pad(month.getMonth() + 1)}`;
  const createdLabel = `创建于 ${createdAt.getFullYear()}.${pad(createdAt.getMonth() + 1)}.${pad(createdAt.getDate())} ${pad(createdAt.getHours())}:${pad(createdAt.getMinutes())}`;
  const stamp = (x: number, y: number, radius: number, point: DailyCheckCalendarPoint) => (
    <Stamp x={x} y={y} radius={radius} day={point.date.getDate()} ink={ink} roughness={roughness} prefix={prefix} />
  );
  if (layout === 'ledger' && !canShareDailyCheckLedger(item)) return null;

  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 490 640" width="490" height="640"
    role="img" aria-label={`${item.content} ${monthLabel} ${DAILY_CHECK_SHARE_LAYOUTS.find(entry => entry.id === layout)?.name}`}
    style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 13 }}>
    <rect width={490} height={640} rx={17} fill={PAPER} />
    {Array.from({ length: 710 }, (_, index) => <circle key={index} cx={12 + rng() * 466} cy={12 + rng() * 616}
      r={0.12 + rng() * 0.55} fill="#73766D" opacity={(0.018 + rng() * 0.085) * 0.45} />)}
    {layout !== 'receipt' && <>
      <Text x={43} y={102} size={titleSize} weight={700}>{item.content.length > 14 ? `${item.content.slice(0, 13)}…` : item.content}</Text>
      <Text x={447} y={82} size={16} fill="#777D77" anchor="end" spacing={2} family={MONO}>{month.getFullYear()}</Text>
      <Text x={447} y={125} size={24} anchor="end">{['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'][month.getMonth()]}月</Text>
      <Rule y={161} />
    </>}
    {layout === 'stamp' && <>
      {['一', '二', '三', '四', '五', '六', '日'].map((label, index) => <Text key={label} x={71 + index * 58} y={212} size={12} fill="#9CA19B" anchor="middle">{label}</Text>)}
      {history.map((point, index) => {
        if (!point.inMonth) return null;
        const x = 71 + index % 7 * 58;
        const y = 254 + Math.floor(index / 7) * (weeks.length === 6 ? 46 : 58);
        return <g key={index}><title>{point.dateLabel} · {point.isCompleted ? '已完成' : point.hasRecord ? '未完成' : '无记录'}</title>
          {point.isCompleted ? stamp(x, y, 17.7, point) : <line x1={x - 4.4} y1={y} x2={x + 4.4} y2={y} stroke="#D2D6D0" />}
        </g>;
      })}
      <Rule y={555} /><Text x={43} y={592} size={11} fill="#A4A7A0" spacing={1} family={MONO}>{createdLabel}</Text>
    </>}
    {layout === 'ledger' && <>
      {[182, 186, 211, 537, 540].map(y => <Rule key={y} x={45} end={444} y={y} />)}
      {[45, 112, 238, 303, 444].map(x => <line key={x} x1={x} y1={182} x2={x} y2={537} stroke="#D6D9D3" strokeWidth={0.8} />)}
      {[45, 238].map(x => <g key={x}>
        <Text x={x + 30} y={204} size={11} fill={MUTED} anchor="middle">日</Text>
        <Text x={x + 119} y={204} size={11} fill={MUTED} anchor="middle" spacing={1.5}>{type === 'duration' ? '时长' : '时刻'}</Text>
      </g>)}
      {Array.from({ length: 16 }, (_, index) => {
        const y = 211 + (index + 1) * 20.2;
        return <g key={index}><Rule x={45} end={444} y={y} color="#D8DAD4" />
          {[0, 1].map(side => {
            const point = days[index + side * 16];
            if (!point) return null;
            const x = side ? 238 : 45;
            const value = point.value;
            const metric = value === null || !Number.isFinite(value) ? '—' : type === 'duration' ? formatDurationMinutes(value) : formatTimeValue(value);
            return <g key={side}>
              <Text x={x + 30} y={y - 5.5} size={12} fill="#818780" anchor="middle" family={MONO}>{pad(point.date.getDate())}</Text>
              <Text x={x + 119} y={y - 5.3} size={metric.length > 8 ? 11 : 14} fill={value === null ? '#BBC0B8' : ink} anchor="middle" family={MONO} weight={600}>{metric}</Text>
            </g>;
          })}
        </g>;
      })}
      <Text x={45} y={582} size={11} fill="#A4A7A0" spacing={1} family={MONO}>{createdLabel}</Text>
    </>}
    {layout === 'punch' && <>
      <Text x={44} y={188} size={11} fill="#858B81" family={MONO} spacing={1.7}>WEEKLY ATTENDANCE CARD</Text>
      <Text x={447} y={188} size={11} fill="#858B81" family={MONO} anchor="end">{pad(month.getMonth() + 1)} / {month.getFullYear()}</Text>
      {weeks.map((week, row) => {
        const y = (weeks.length === 6 ? 225 : 231) + row * (weeks.length === 6 ? 50 : 56);
        return <g key={row}>
          <Text x={48} y={y + 8} size={12} fill="#858B81" family={MONO}>W{pad(row + 1)}</Text><Rule x={96} end={448} y={y + 25} />
          {Array.from({ length: 7 }, (_, col) => {
            const point = week.find(entry => (entry.date.getDay() + 6) % 7 === col);
            const x = 119 + col * 49;
            return <g key={col}>
              <rect x={x - 19} y={y - 16} width={39} height={39} rx={5} fill="none" stroke="#DBDDD7" strokeWidth={0.8} />
              {point && <>{point.isCompleted ? stamp(x, y + 3, 12.4, point) : <circle cx={x} cy={y + 3} r={11.3} fill="none" stroke="#D6DAD2" />}
                <Text x={x} y={y + 38} size={8} fill="#A6AAA3" anchor="middle" family={MONO}>{pad(point.date.getDate())}</Text></>}
            </g>;
          })}
        </g>;
      })}
      <Rule y={weeks.length === 6 ? 548 : 533} />
      <Text x={44} y={weeks.length === 6 ? 577 : 562} size={10} fill="#999E96" family={MONO} spacing={1.8}>PUNCHES</Text>
      <Text x={162} y={weeks.length === 6 ? 577 : 562} size={21} fill={ink} weight={700} family={MONO}>{pad(completed)} / {pad(total)}</Text>
      <Text x={446} y={weeks.length === 6 ? 577 : 562} size={10} fill="#949A91" anchor="end" family={MONO}>KEEP GOING / {month.getFullYear()}</Text>
      <Text x={44} y={609} size={9} fill="#A9ACA5" family={MONO} spacing={1}>LUMOSTIME · PERSONAL HABIT ARCHIVE</Text>
    </>}
    {layout === 'receipt' && <>
      <Text x={45} y={62} size={10} fill="#999D96" family={MONO} spacing={1.6}>PRIVATE RECORD / PAPER NO. 004</Text><Rule y={79} />
      <Text x={43} y={136} size={titleSize} weight={700}>{item.content.length > 14 ? `${item.content.slice(0, 13)}…` : item.content}</Text>
      <Text x={447} y={160} size={12} fill={MUTED} anchor="end" family={MONO}>{monthLabel}</Text><Rule y={178} />
      <Text x={46} y={215} size={12} fill="#92978F" family={MONO} spacing={1.7}>MONTHLY COMPLETION</Text>
      <Text x={43} y={304} size={100} fill={ink} family={MONO} weight={700} spacing={-5}>{pad(completed)}</Text>
      <Text x={232} y={302} size={30} fill="#899088" family={MONO}>/ {total}</Text>
      <Text x={447} y={295} size={26} anchor="end" weight={600} family={MONO}>{total ? Math.round(completed / total * 100) : 0}%</Text><Rule x={45} end={445} y={332} />
      {days.map((point, index) => <rect key={index} x={46.4 + index * 400 / total} y={348} width={400 / total - 2.6} height={30} rx={1.4} fill={point.isCompleted ? ink : '#E1E3DC'} />)}
      <Text x={45} y={407} size={10} fill="#999F97" family={MONO} spacing={1.5}>WEEK</Text>
      <Text x={302} y={407} size={10} fill="#999F97" family={MONO}>COMPLETED</Text>
      <Text x={445} y={407} size={10} fill="#999F97" family={MONO} anchor="end">RATE</Text>
      {weeks.map((week, index) => {
        const done = week.filter(point => point.isCompleted).length;
        const y = 436 + index * 29;
        return <g key={index}>
          <Text x={45} y={y} size={12} fill="#777D75" family={MONO}>W{pad(index + 1)} / {pad(week[0].date.getDate())}—{pad(week[week.length - 1].date.getDate())}</Text>
          <Text x={335} y={y} size={13} fill={ink} family={MONO} anchor="end" weight={600}>{done} / {week.length}</Text>
          <Text x={445} y={y} size={13} family={MONO} anchor="end">{Math.round(done / week.length * 100)}%</Text><Rule x={45} end={445} y={y + 9} color="#E0E2DC" />
        </g>;
      })}
      <Rule x={45} end={445} y={weeks.length > 5 ? 599 : 587} dashed />
      <Text x={45} y={weeks.length > 5 ? 617 : 605} size={10} fill="#A0A49C" family={MONO} spacing={1}>EVERY SMALL DAY COUNTS.</Text>
      <Text x={445} y={weeks.length > 5 ? 617 : 605} size={10} fill="#A0A49C" family={MONO} anchor="end">LUMOSTIME</Text>
    </>}
  </svg>;
};
