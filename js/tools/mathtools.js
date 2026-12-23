// 수학 / 논리 / 랜덤
import { tool, makeIO, h, kvTable } from '../core.js';

const CAT = '수학 / 논리 / 랜덤';

tool({
  id: 'statistics', cat: CAT, name: '산술 / 통계 계산',
  desc: '숫자 목록의 합계, 평균, 중앙값, 표준편차를 구합니다.',
  keywords: 'sum average mean median stddev statistics variance',
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: '숫자 목록 (공백/쉼표/줄바꿈 구분)', rows: 6, value: '12, 7, 3, 9, 15, 8, 22, 4' }],
      outputHTML: true, runOnLoad: true,
      process(text) {
        const nums = text.split(/[\s,;]+/).filter(Boolean).map(Number);
        if (!nums.length) throw new Error('숫자를 입력하세요.');
        if (!nums.every(Number.isFinite)) throw new Error('목록에 올바른 숫자만 입력하세요.');
        const n = nums.length;
        const sum = nums.reduce((a, b) => a + b, 0);
        const mean = sum / n;
        const sorted = [...nums].sort((a, b) => a - b);
        const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
        const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
        const sampleVar = n > 1 ? nums.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
        const freq = {};
        nums.forEach((x) => (freq[x] = (freq[x] || 0) + 1));
        const maxFreq = Object.values(freq).reduce((max, count) => Math.max(max, count), 0);
        const modes = Object.entries(freq).filter(([, f]) => f === maxFreq && maxFreq > 1).map(([v]) => v);
        const fix = (x) => +x.toFixed(6);
        return kvTable([
          ['개수 (count)', n],
          ['합계 (sum)', fix(sum)],
          ['평균 (mean)', fix(mean)],
          ['중앙값 (median)', fix(median)],
          ['최빈값 (mode)', modes.length ? modes.join(', ') : '없음'],
          ['최소 (min)', fix(sorted[0])],
          ['최대 (max)', fix(sorted[n - 1])],
          ['범위 (range)', fix(sorted[n - 1] - sorted[0])],
          ['분산 (모집단)', fix(variance)],
          ['표준편차 (모집단)', fix(Math.sqrt(variance))],
          ['표준편차 (표본)', fix(Math.sqrt(sampleVar))],
          ['곱 (product)', fix(nums.reduce((a, b) => a * b, 1))],
        ]);
      },
    });
  },
});

tool({
  id: 'bitwise', cat: CAT, name: '비트 논리 연산',
  desc: '비트 폭을 정해 논리 연산, 시프트, 회전을 계산합니다.',
  keywords: 'bitwise and or xor not shift rotate',
  render(root) {
    makeIO(root, {
      inputs: [
        { id: 'a', label: '값 A', rows: 1, value: '0b10110100' },
        { id: 'b', label: '값 B (시프트·회전 횟수, NOT은 생략)', rows: 1, value: '0b01101001' },
      ],
      options: [
        { id: 'op', label: '연산', type: 'select', values: [['and', 'A AND B'], ['or', 'A OR B'], ['xor', 'A XOR B'], ['not', 'NOT A'], ['shl', 'A << B'], ['shr', 'A >> B'], ['rol', 'A 회전(왼쪽) B'], ['ror', 'A 회전(오른쪽) B']] },
        { id: 'bits', label: '비트 폭', type: 'select', values: [['8', '8'], ['16', '16'], ['32', '32'], ['64', '64']], value: '32' },
      ],
      outputHTML: true, runOnLoad: true,
      process(v, o) {
        const parse = (s) => {
          s = s.trim().toLowerCase().replace(/_/g, '');
          if (!/^(?:[+-]?\d+|0b[01]+|0o[0-7]+|0x[\da-f]+)$/.test(s))
            throw new Error('2진수, 8진수, 10진수 또는 16진수 정수를 입력하세요.');
          return BigInt(s);
        };
        const bits = BigInt(o.bits);
        const mask = (1n << bits) - 1n;
        const a = parse(v.a) & mask;
        const amount = o.op === 'not' || !v.b.trim() ? 0n : parse(v.b);
        if (amount < 0n && ['shl', 'shr', 'rol', 'ror'].includes(o.op))
          throw new Error('시프트·회전 횟수는 0 이상이어야 합니다.');
        const b = amount & mask;
        let r;
        switch (o.op) {
          case 'and': r = a & b; break;
          case 'or': r = a | b; break;
          case 'xor': r = a ^ b; break;
          case 'not': r = ~a & mask; break;
          case 'shl': r = amount >= bits ? 0n : (a << amount) & mask; break;
          case 'shr': r = amount >= bits ? 0n : a >> amount; break;
          case 'rol': { const s = b % bits; r = ((a << s) | (a >> (bits - s))) & mask; break; }
          case 'ror': { const s = b % bits; r = ((a >> s) | (a << (bits - s))) & mask; break; }
        }
        const w = Number(bits);
        return kvTable([
          ['결과 (10진)', r.toString()],
          ['결과 (16진)', '0x' + r.toString(16).toUpperCase().padStart(w / 4, '0')],
          ['결과 (2진)', r.toString(2).padStart(w, '0').replace(/(.{4})(?=.)/g, '$1 ')],
          ['결과 (8진)', '0o' + r.toString(8)],
          ['A (2진)', a.toString(2).padStart(w, '0').replace(/(.{4})(?=.)/g, '$1 ')],
          ['B (2진)', b.toString(2).padStart(w, '0').replace(/(.{4})(?=.)/g, '$1 ')],
        ]);
      },
    });
  },
});

/* ---------- 수식 계산기 (안전한 파서) ---------- */
function evalMath(expr) {
  const tokens = expr.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z_]\w*|\S/g);
  if (!tokens) throw new Error('빈 수식입니다.');
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const consts = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };
  const funcs = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, log2: Math.log2,
    exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
    factorial: (n) => {
      if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('factorial에는 0~170 사이의 정수를 입력하세요.');
      let r = 1;
      for (let i = 2; i <= n; i++) r *= i;
      return r;
    },
  };
  function parseExpr() { return parseAddSub(); }
  function parseAddSub() {
    let v = parseMulDiv();
    while (peek() === '+' || peek() === '-') { const op = next(); const r = parseMulDiv(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  function parseMulDiv() {
    let v = parseUnary();
    while (['*', '/', '%'].includes(peek())) { const op = next(); const r = parseUnary(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; }
    return v;
  }
  function parseUnary() {
    if (peek() === '-') { next(); return -parseUnary(); }
    if (peek() === '+') { next(); return parseUnary(); }
    return parsePow();
  }
  function parsePow() {
    const v = parseAtom();
    if (peek() === '^') { next(); return v ** parseUnary(); }
    return v;
  }
  function parseAtom() {
    const t = next();
    if (t === '(') { const v = parseExpr(); if (next() !== ')') throw new Error('괄호가 맞지 않습니다.'); return v; }
    if (!t) throw new Error('수식이 끝나지 않았습니다.');
    if (/^(?:\d|\.\d)/.test(t)) return Number(t);
    if (Object.hasOwn(consts, t)) return consts[t];
    if (Object.hasOwn(funcs, t)) {
      if (next() !== '(') throw new Error(`${t} 뒤에 (가 필요합니다.`);
      const arg = parseExpr();
      if (peek() === ',') throw new Error(`${t}에는 인수 한 개만 입력하세요.`);
      if (next() !== ')') throw new Error('괄호가 맞지 않습니다.');
      return funcs[t](arg);
    }
    throw new Error('알 수 없는 토큰: ' + t);
  }
  const result = parseExpr();
  if (pos < tokens.length) throw new Error('수식 끝에 남은 토큰: ' + tokens[pos]);
  return result;
}

tool({
  id: 'math-eval', cat: CAT, name: '수식 계산기',
  desc: '줄마다 수식을 입력해 함수와 상수를 계산합니다.',
  keywords: 'math calculator evaluate expression formula sin cos sqrt log pi',
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: '수식', rows: 3, value: 'sqrt(2) * sin(pi/4) + log(1000)' }],
      outputHTML: true, runOnLoad: true,
      process(text) {
        if (!text.trim()) return '';
        const lines = text.split('\n').filter((l) => l.trim());
        const rows = lines.map((line) => {
          try { return [line, String(evalMath(line))]; }
          catch (e) { return [line, '오류: ' + e.message]; }
        });
        return kvTable(rows);
      },
    });
    root.append(h('details', { class: 'note', style: { marginTop: '10px' } },
      h('summary', null, '지원하는 함수와 기호'),
      h('p', null, 'sin, cos, tan, asin, acos, atan, sqrt, cbrt, abs, ln, log, log2, exp, floor, ceil, round, sign, factorial'),
      h('p', null, '상수는 pi, e, tau이며 연산자는 +, -, *, /, %, ^입니다. factorial은 0~170의 정수만 받습니다.')));
  },
});

tool({
  id: 'percentage', cat: CAT, name: '퍼센트 계산기',
  desc: '비율, 증감률, 퍼센트 적용 전후의 값을 계산합니다.',
  keywords: 'percent percentage ratio increase decrease',
  render(root) {
    makeIO(root, {
      inputs: null,
      options: [
        { id: 'type', label: '계산', type: 'select', values: [
          ['pOfN', 'X%의 값 (X% of N)'],
          ['isWhat', 'A는 B의 몇 %'],
          ['change', 'A에서 B로 증감률'],
          ['addP', 'N에 X% 더하기'],
          ['subP', 'N에서 X% 빼기'],
        ] },
        { id: 'x', label: '값 1', type: 'number', value: 25, size: 100 },
        { id: 'y', label: '값 2', type: 'number', value: 200, size: 100 },
      ],
      outputHTML: true, runOnLoad: true,
      process(_, o) {
        const x = parseFloat(o.x), y = parseFloat(o.y);
        if (isNaN(x) || isNaN(y)) throw new Error('숫자를 입력하세요.');
        if ((o.type === 'change' && x === 0) || (o.type === 'isWhat' && y === 0))
          throw new Error('기준값이 0이면 비율을 계산할 수 없습니다.');
        const fix = (v) => +v.toFixed(6);
        let label, result;
        switch (o.type) {
          case 'pOfN': label = `${x}% of ${y}`; result = fix(x / 100 * y); break;
          case 'isWhat': label = `${x}는 ${y}의`; result = fix(x / y * 100) + ' %'; break;
          case 'change': {
            const rate = fix((y - x) / x * 100);
            label = `${x} → ${y} 증감률`;
            result = (rate >= 0 ? '+' : '') + rate + ' %';
            break;
          }
          case 'addP': label = `${y}에 ${x}% 더하기`; result = fix(y * (1 + x / 100)); break;
          case 'subP': label = `${y}에서 ${x}% 빼기`; result = fix(y * (1 - x / 100)); break;
        }
        return kvTable([[label, result]]);
      },
    });
  },
});

/* ---------- 범용 단위 변환기 ---------- */
const UNIT_CATEGORIES = {
  length: {
    label: '길이', from: 'm', to: 'cm',
    units: [
      { id: 'mm', label: '밀리미터', symbol: 'mm', factor: 0.001 },
      { id: 'cm', label: '센티미터', symbol: 'cm', factor: 0.01 },
      { id: 'm', label: '미터', symbol: 'm', factor: 1 },
      { id: 'km', label: '킬로미터', symbol: 'km', factor: 1000 },
      { id: 'in', label: '인치', symbol: 'in', factor: 0.0254 },
      { id: 'ft', label: '피트', symbol: 'ft', factor: 0.3048 },
      { id: 'yd', label: '야드', symbol: 'yd', factor: 0.9144 },
      { id: 'mi', label: '마일', symbol: 'mi', factor: 1609.344 },
    ],
  },
  area: {
    label: '넓이', from: 'pyeong', to: 'm2',
    units: [
      { id: 'mm2', label: '제곱밀리미터', symbol: 'mm²', factor: 0.000001 },
      { id: 'cm2', label: '제곱센티미터', symbol: 'cm²', factor: 0.0001 },
      { id: 'm2', label: '제곱미터', symbol: 'm²', factor: 1 },
      { id: 'km2', label: '제곱킬로미터', symbol: 'km²', factor: 1000000 },
      { id: 'pyeong', label: '평', symbol: '평', factor: 400 / 121 },
      { id: 'are', label: '아르', symbol: 'a', factor: 100 },
      { id: 'ha', label: '헥타르', symbol: 'ha', factor: 10000 },
      { id: 'acre', label: '에이커', symbol: 'ac', factor: 4046.8564224 },
      { id: 'ft2', label: '제곱피트', symbol: 'ft²', factor: 0.09290304 },
    ],
  },
  weight: {
    label: '무게', from: 'kg', to: 'lb',
    units: [
      { id: 'mg', label: '밀리그램', symbol: 'mg', factor: 0.000001 },
      { id: 'g', label: '그램', symbol: 'g', factor: 0.001 },
      { id: 'kg', label: '킬로그램', symbol: 'kg', factor: 1 },
      { id: 't', label: '톤', symbol: 't', factor: 1000 },
      { id: 'oz', label: '온스', symbol: 'oz', factor: 0.028349523125 },
      { id: 'lb', label: '파운드', symbol: 'lb', factor: 0.45359237 },
    ],
  },
  temperature: {
    label: '온도', from: 'c', to: 'f',
    units: [
      { id: 'c', label: '섭씨', symbol: '°C', toBase: (v) => v, fromBase: (v) => v },
      { id: 'f', label: '화씨', symbol: '°F', toBase: (v) => (v - 32) * 5 / 9, fromBase: (v) => v * 9 / 5 + 32 },
      { id: 'k', label: '켈빈', symbol: 'K', toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
    ],
  },
  volume: {
    label: '부피', from: 'l', to: 'ml',
    units: [
      { id: 'ml', label: '밀리리터', symbol: 'mL', factor: 0.001 },
      { id: 'l', label: '리터', symbol: 'L', factor: 1 },
      { id: 'm3', label: '세제곱미터', symbol: 'm³', factor: 1000 },
      { id: 'tsp', label: '티스푼 (미국)', symbol: 'tsp', factor: 0.00492892159375 },
      { id: 'tbsp', label: '테이블스푼 (미국)', symbol: 'tbsp', factor: 0.01478676478125 },
      { id: 'cup', label: '컵 (미국)', symbol: 'cup', factor: 0.2365882365 },
      { id: 'floz', label: '액량 온스 (미국)', symbol: 'fl oz', factor: 0.0295735295625 },
      { id: 'gal-us', label: '갤런 (미국)', symbol: 'US gal', factor: 3.785411784 },
      { id: 'gal-uk', label: '갤런 (영국)', symbol: 'imp gal', factor: 4.54609 },
    ],
  },
  speed: {
    label: '속도', from: 'kmh', to: 'ms',
    units: [
      { id: 'ms', label: '미터/초', symbol: 'm/s', factor: 1 },
      { id: 'kmh', label: '킬로미터/시', symbol: 'km/h', factor: 1 / 3.6 },
      { id: 'mph', label: '마일/시', symbol: 'mph', factor: 0.44704 },
      { id: 'knot', label: '노트', symbol: 'kn', factor: 1852 / 3600 },
      { id: 'fts', label: '피트/초', symbol: 'ft/s', factor: 0.3048 },
    ],
  },
};

function formatConvertedNumber(value) {
  if (Object.is(value, -0) || Math.abs(value) < 1e-15) value = 0;
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9))
    return value.toExponential(10).replace(/\.?0+e/, 'e').replace('e+', 'e');
  return Number(value.toPrecision(12)).toLocaleString('en-US', { maximumFractionDigits: 15 });
}

tool({
  id: 'unit-converter', cat: CAT, name: '범용 단위 변환기',
  desc: '단위를 바꾸고 전체 환산표를 확인합니다.',
  keywords: '단위 변환 길이 넓이 면적 무게 질량 온도 섭씨 화씨 켈빈 부피 속도 unit converter length area weight temperature volume speed',
  render(root) {
    const initial = UNIT_CATEGORIES['length'];
    const unitValues = (category) => category.units.map((unit) => [unit.id, `${unit.label} (${unit.symbol})`]);
    const io = makeIO(root, {
      inputs: [{ id: 'input', label: '변환할 값', rows: 1, value: '1' }],
      options: [
        { id: 'category', label: '분류', type: 'select', values: Object.entries(UNIT_CATEGORIES).map(([id, category]) => [id, category.label]) },
        { id: 'from', label: '변환 전 단위', type: 'select', values: unitValues(initial), value: initial.from },
        { id: 'to', label: '변환 후 단위', type: 'select', values: unitValues(initial), value: initial.to },
      ],
      outputHTML: true, runOnLoad: true,
      process(text, o) {
        const raw = text.trim().replace(/,/g, '');
        if (!raw) throw new Error('변환할 값을 입력하세요.');
        const value = Number(raw);
        if (!Number.isFinite(value)) throw new Error('올바른 숫자를 입력하세요.');
        const category = UNIT_CATEGORIES[o.category];
        const from = category?.units.find((unit) => unit.id === o.from);
        const to = category?.units.find((unit) => unit.id === o.to);
        if (!category || !from || !to) throw new Error('변환 단위를 다시 선택하세요.');
        const base = from.toBase ? from.toBase(value) : value * from.factor;
        const convert = (unit) => unit.fromBase ? unit.fromBase(base) : base / unit.factor;
        return kvTable([
          [`변환 결과 (${from.symbol} → ${to.symbol})`, `${formatConvertedNumber(convert(to))} ${to.symbol}`],
          ...category.units.map((unit) => [
            `${unit.label} (${unit.symbol})`,
            `${formatConvertedNumber(convert(unit))} ${unit.symbol}`,
          ]),
        ]);
      },
    });

    const syncUnits = () => {
      const category = UNIT_CATEGORIES[io.optEls.category.value];
      const replaceOptions = (select, selected) => select.replaceChildren(
        ...unitValues(category).map(([value, label]) => h('option', { value, selected: value === selected }, label)),
      );
      replaceOptions(io.optEls.from, category.from);
      replaceOptions(io.optEls.to, category.to);
    };
    // makeIO의 자동 실행 리스너보다 먼저 선택지를 바꿔 중간 오류 출력을 방지한다.
    io.optEls.category.addEventListener('change', syncUnits, true);
  },
});

function generationCount(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1 || count > 100_000)
    throw new Error('개수는 1~100,000 사이의 정수로 입력하세요.');
  return count;
}

function randomBelow(size) {
  const limit = Math.floor(2 ** 53 / size) * size;
  const words = new Uint32Array(2);
  let value;
  do {
    crypto.getRandomValues(words);
    value = (words[0] & 0x1fffff) * 2 ** 32 + words[1];
  } while (value >= limit);
  return value % size;
}

tool({
  id: 'random-number', cat: CAT, name: '랜덤 숫자 생성기',
  desc: '원하는 범위에서 무작위 정수나 실수를 뽑습니다.',
  keywords: 'random number generate dice',
  render(root) {
    const io = makeIO(root, {
      inputs: null,
      options: [
        { id: 'min', label: '최소', type: 'number', value: 1, size: 90 },
        { id: 'max', label: '최대', type: 'number', value: 100, size: 90 },
        { id: 'count', label: '개수', type: 'number', value: 5, size: 80 },
        { id: 'type', label: '유형', type: 'select', values: [['int', '정수'], ['float', '실수']] },
        { id: 'unique', label: '중복 없이', type: 'checkbox' },
      ],
      note: '한 번에 10만 개까지 생성합니다. 중복 제외는 정수만 지원합니다.',
      actions: [{ id: 'gen', label: '생성' }],
      process(_, o) {
        const min = parseFloat(o.min), max = parseFloat(o.max), count = generationCount(o.count);
        if (!Number.isFinite(min) || !Number.isFinite(max)) throw new Error('최소와 최대를 입력하세요.');
        if (min > max) throw new Error('최소가 최대보다 큽니다.');
        if (o.type === 'float') {
          return Array.from({ length: count }, () => {
            const ratio = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
            const value = min * (1 - ratio) + max * ratio;
            return Math.max(min, Math.min(max, +value.toFixed(6)));
          }).join('\n');
        }
        const lo = Math.ceil(min), hi = Math.floor(max), range = hi - lo + 1;
        if (range < 1) throw new Error('범위에 정수가 없습니다.');
        if (![lo, hi, range].every(Number.isSafeInteger)) throw new Error('안전하게 계산할 수 있는 정수 범위를 넘습니다.');
        if (!o.unique) return Array.from({ length: count }, () => lo + randomBelow(range)).join('\n');
        if (count > range) throw new Error(`중복 없이 ${count}개를 뽑기엔 범위가 좁습니다 (${range}개).`);
        // Partial Fisher–Yates stores only the slots moved during sampling.
        const swaps = new Map();
        return Array.from({ length: count }, (_, i) => {
          const last = range - i - 1, index = randomBelow(last + 1);
          const picked = swaps.get(index) ?? index;
          swaps.set(index, swaps.get(last) ?? last);
          return lo + picked;
        }).join('\n');
      },
    });
    io.optEls.type.addEventListener('change', () => { io.optEls.unique.disabled = io.optEls.type.value === 'float'; });
    io.run();
  },
});

/* ---------- UUID / ULID / NanoID ---------- */
function uuidFromBytes(b) {
  const s = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
function uuidV4() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10xx
  return uuidFromBytes(b);
}
function uuidV7() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let t = Date.now(); // 앞 48비트가 밀리초 타임스탬프라 생성 순서대로 정렬된다
  for (let i = 5; i >= 0; i--) { b[i] = t & 0xff; t = Math.floor(t / 256); }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  return uuidFromBytes(b);
}
const CROCKFORD32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function ulid() {
  let t = Date.now(), time = '';
  for (let i = 0; i < 10; i++) { time = CROCKFORD32[t % 32] + time; t = Math.floor(t / 32); }
  const r = crypto.getRandomValues(new Uint8Array(16));
  return time + [...r].map((x) => CROCKFORD32[x & 31]).join('');
}
const NANO_ALPHABET = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';
function nanoid(size, alphabet = NANO_ALPHABET) {
  const chars = Array.from(alphabet);
  if (chars.length < 2 || chars.length > 255 || new Set(chars).size !== chars.length)
    throw new Error('NanoID 알파벳은 중복 없는 문자 2~255개로 구성해야 합니다.');
  const limit = Math.floor(256 / chars.length) * chars.length;
  let out = '';
  while (Array.from(out).length < size) {
    const bytes = crypto.getRandomValues(new Uint8Array(Math.max(16, size * 2)));
    for (const byte of bytes) {
      if (byte < limit) out += chars[byte % chars.length];
      if (Array.from(out).length === size) break;
    }
  }
  return out;
}

function dateRows(milliseconds) {
  if (!Number.isFinite(milliseconds) || Math.abs(milliseconds) > 8640000000000000) return [['생성 시각', '표현 가능한 날짜 범위를 벗어남']];
  const date = new Date(milliseconds);
  return [['생성 시각 (UTC)', date.toISOString()], ['생성 시각 (로컬)', date.toLocaleString('ko-KR')], ['Unix 밀리초', String(Math.trunc(milliseconds))]];
}

function analyzeUuid(value) {
  let normalized = value.trim().replace(/^urn:uuid:/i, '').replace(/^\{(.*)\}$/, '$1').toLowerCase();
  if (/^[0-9a-f]{32}$/.test(normalized)) normalized = normalized.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(normalized))
    throw new Error('올바른 UUID 형식이 아닙니다. 32자리 16진수 또는 하이픈이 포함된 표준 형식을 입력하세요.');
  const hex = normalized.replace(/-/g, '');
  const version = parseInt(hex[12], 16);
  const variantBits = parseInt(hex[16], 16);
  const variant = variantBits < 8 ? 'NCS 호환 (0xxx)' : variantBits < 12 ? 'RFC 4122/9562 (10xx)' : variantBits < 14 ? 'Microsoft 호환 (110x)' : '예약됨 (111x)';
  const isNil = /^0{32}$/.test(hex);
  const isMax = /^f{32}$/.test(hex);
  const rows = [['형식', '유효'], ['정규화', normalized]];
  if (isNil || isMax) {
    rows.push(['특수 값', isNil ? 'Nil UUID (모든 비트 0)' : 'Max UUID (모든 비트 1)']);
    return rows;
  }
  rows.push(['버전', version >= 1 && version <= 8 ? `v${version}` : `알 수 없음 (${version})`], ['Variant', variant]);
  if (version === 1 || version === 6) {
    const timestampHex = version === 1
      ? hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8)
      : hex.slice(0, 12) + hex.slice(13, 16);
    const unix100ns = BigInt('0x' + timestampHex) - 0x01b21dd213814000n;
    rows.push(...dateRows(Number(unix100ns / 10000n)));
    if (version === 1) rows.push(['Node 필드', hex.slice(20).match(/../g).join(':')], ['Clock sequence', String(parseInt(hex.slice(16, 20), 16) & 0x3fff)]);
  } else if (version === 7) {
    rows.push(...dateRows(Number(BigInt('0x' + hex.slice(0, 12)))));
  } else {
    rows.push(['Timestamp', `UUID v${version}에는 표준 timestamp가 없습니다.`]);
  }
  if (variantBits < 8 || variantBits >= 12) rows.push(['주의', '현재 표준 RFC variant가 아니므로 버전 해석이 유효하지 않을 수 있습니다.']);
  return rows;
}

function analyzeUlid(value) {
  const normalized = value.trim().toUpperCase();
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(normalized))
    throw new Error('올바른 ULID가 아닙니다. I, L, O, U를 제외한 Crockford Base32 26자리이며 첫 문자는 0~7이어야 합니다.');
  let milliseconds = 0n;
  for (const char of normalized.slice(0, 10)) milliseconds = milliseconds * 32n + BigInt(CROCKFORD32.indexOf(char));
  return [
    ['형식', '유효'], ['정규화', normalized],
    ...dateRows(Number(milliseconds)),
    ['시간 부분', normalized.slice(0, 10)], ['랜덤 부분', normalized.slice(10)],
    ['정렬 특성', '문자열 사전순으로 생성 시각 정렬 가능'],
  ];
}

function analyzeNanoId(value, alphabet) {
  const id = value.trim();
  if (!id) throw new Error('검사할 NanoID를 입력하세요.');
  const chars = Array.from(alphabet);
  if (chars.length < 2 || chars.length > 255 || new Set(chars).size !== chars.length)
    throw new Error('NanoID 알파벳은 중복 없는 문자 2~255개로 구성해야 합니다.');
  const invalid = [...new Set(Array.from(id).filter((char) => !chars.includes(char)))];
  const length = Array.from(id).length;
  const entropy = length * Math.log2(chars.length);
  const collision50 = Math.sqrt(2 * Math.log(2)) * 2 ** (entropy / 2);
  return [
    ['형식', invalid.length ? '지정한 알파벳에 없는 문자 포함' : '지정한 알파벳 기준 유효'],
    ['길이', String(length)], ['알파벳 크기', String(chars.length)],
    ['추정 엔트로피', `${entropy.toFixed(2)} bit`],
    ['충돌 확률 약 50% 도달', `${collision50.toExponential(3)}개 생성 시점 (균등 생성 가정)`],
    ['허용되지 않은 문자', invalid.join(' ') || '없음'],
    ['메타데이터', '버전과 timestamp가 내장되지 않아 추출할 수 없음'],
  ];
}

tool({
  id: 'uuid-generate', cat: CAT, name: 'UUID / ULID / NanoID 생성·분석기',
  desc: '식별자를 만들거나 형식과 생성 시각을 확인합니다.',
  keywords: 'uuid guid ulid nanoid unique id generate analyze validate timestamp variant entropy random v1 v4 v6 v7 메타데이터',
  render(root) {
    const io = makeIO(root, {
      inputs: [{ id: 'input', label: '분석할 식별자', rows: 2, placeholder: 'UUID, ULID 또는 NanoID를 입력하세요.' }],
      options: [
        { id: 'type', label: '종류', type: 'select', values: [['v4', 'UUID v4 (랜덤)'], ['v7', 'UUID v7 (시간 정렬)'], ['ulid', 'ULID'], ['nano', 'NanoID'], ['nil', 'NIL UUID']] },
        { id: 'analyzeAs', label: '분석 형식', type: 'select', values: [['auto', '자동 판별'], ['uuid', 'UUID'], ['ulid', 'ULID'], ['nano', 'NanoID']] },
        { id: 'count', label: '개수', type: 'number', value: 5, size: 80 },
        { id: 'len', label: 'NanoID 길이', type: 'number', value: 21, size: 80 },
        { id: 'alphabet', label: 'NanoID 알파벳', type: 'text', value: NANO_ALPHABET, size: 300 },
        { id: 'upper', label: '대문자', type: 'checkbox' },
        { id: 'nodash', label: '하이픈 제거', type: 'checkbox' },
      ],
      actions: [{ id: 'gen', label: '생성' }, { id: 'analyze', label: '분석' }],
      outputHTML: true, autorun: false,
      note: 'UUID와 ULID 이외의 값은 NanoID 알파벳으로 검사합니다. UUID v1의 Node 값은 실제 MAC 주소와 다를 수 있습니다.',
      process(text, o, action) {
        if (action === 'analyze') {
          const value = text.trim();
          if (!value) throw new Error('분석할 식별자를 입력하세요.');
          const uuidLike = /^(?:urn:uuid:)?(?:\{[0-9a-f-]{36}\}|[0-9a-f-]{36}|[0-9a-f]{32})$/i.test(value);
          const ulidLike = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(value);
          const kind = o.analyzeAs === 'auto' ? (uuidLike ? 'uuid' : ulidLike ? 'ulid' : 'nano') : o.analyzeAs;
          const rows = kind === 'uuid' ? analyzeUuid(value) : kind === 'ulid' ? analyzeUlid(value) : analyzeNanoId(value, o.alphabet);
          return kvTable(rows);
        }
        const n = Math.min(1000, Math.max(1, Math.floor(+o.count) || 1));
        const gen = {
          v4: uuidV4, v7: uuidV7, ulid,
          nano: () => nanoid(Math.min(128, Math.max(2, Math.floor(+o.len) || 21)), o.alphabet),
          nil: () => '00000000-0000-0000-0000-000000000000',
        }[o.type];
        let out = Array.from({ length: n }, gen);
        if (o.nodash) out = out.map((s) => s.replace(/-/g, ''));
        if (o.upper && o.type !== 'nano') out = out.map((s) => s.toUpperCase());
        return h('pre', { style: { margin: 0, whiteSpace: 'pre-wrap' } }, out.join('\n'));
      },
    });
    io.run();
  },
});

tool({
  id: 'random-port', cat: CAT, name: '랜덤 포트 생성기',
  desc: '1024~65535 범위에서 포트 번호를 무작위로 뽑습니다.',
  keywords: 'random port tcp udp',
  render(root) {
    const io = makeIO(root, {
      inputs: null,
      options: [
        { id: 'range', label: '범위', type: 'select', values: [['user', '등록 포트 (1024~49151)'], ['dynamic', '동적 포트 (49152~65535)'], ['all', '전체 비특권 (1024~65535)']] },
        { id: 'count', label: '개수', type: 'number', value: 5, size: 80 },
      ],
      note: '한 번에 10만 개까지 생성합니다. 실제 포트 사용 여부는 확인하지 않습니다.',
      actions: [{ id: 'gen', label: '생성' }],
      process(_, o) {
        const ranges = { user: [1024, 49151], dynamic: [49152, 65535], all: [1024, 65535] };
        const [lo, hi] = ranges[o.range];
        return Array.from({ length: generationCount(o.count) }, () => lo + randomBelow(hi - lo + 1)).join('\n');
      },
    });
    io.run();
  },
});
