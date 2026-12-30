let globalChartData = null;
let currentDisplayCorpName = '';
let charts = [];

const chartExplanations = {
    0: { // 1번 차트
        title: "1. 실적 추이",
        purpose: "기업의 외형(매출) 성장과 실제 이익 규모의 장기적 추세를 직관적으로 파악합니다.",
        action: "시클리컬 기업의 이익 사이클 주기를 확인하여 현재 실적이 바닥인지, 호황기 고점인지 판단합니다."
    },
    1: { // 2번 차트
        title: "2. 매출액 & 이익률",
        purpose: "외형 성장과 수익성(마진)이 함께 상승하는지 동행성을 점검합니다.",
        action: "악화되던 이익률이 바닥을 찍고 턴어라운드(Turn-around)하는 시점을 포착하는 데 유용합니다."
    },
    2: { // 3번 차트
        title: "3. 이익 구조 (매출총이익률 & 판관비율)",
        purpose: "기업의 원가 경쟁력과 고정비(판관비) 통제 능력을 파악합니다.",
        action: "매출총이익률은 유지되는데 판관비율만 증가했다면, 향후 불황이 끝나고 매출 회복 시 '영업레버리지' 효과로 이익이 급증할 수 있음을 암시합니다."
    },
    3: { // 4번 차트
        title: "4. 이익 및 현금흐름 퀄리티",
        purpose: "장부상 이익(영업이익)과 실제 통장에 꽂힌 현금(OCF)의 괴리를 점검합니다.",
        action: "흑자부도 위험을 방지합니다. 흑자인데 영업활동현금흐름이 마이너스(-)라면 분식회계나 자금 압박 리스크를 의심해야 합니다."
    },
    4: { // 5번 차트
        title: "5. 이자보상배율 (안전성)",
        purpose: "기업의 부채 상환 능력 및 파산 위험을 점검합니다.",
        action: "이자보상배율이 1 미만이면 번 돈으로 이자도 못 낸다는 의미입니다. 특히 불황(다운사이클)을 버틸 재무적 체력이 있는지 검증합니다."
    },
    5: { // 6번 차트
        title: "6. 잉여 자금 및 실적",
        purpose: "기업의 실질적인 여유 현금력(안전마진)을 파악합니다.",
        action: "시가총액 대비 순현금 비중이 높을수록 하방 경직성이 강합니다. 불황기에도 버티기가 가능한 든든한 체력을 의미합니다."
    },
    6: { // 7번 차트
        title: "7. 현금흐름 3대 지표",
        purpose: "우량 기업의 정석적인 현금 운용 패턴 '영업(+), 투자(-), 재무(-)'인지 확인합니다.",
        action: "불황기에 돈을 벌지 못해(영업-) 자산을 팔거나(투자+) 빚을 내는(재무+) 등 현금흐름 악화 패턴이 나타나는지 경계합니다."
    },
    7: { // 8번 차트
        title: "8. 자본 효율성 (ROE, ROIC, PBR)",
        purpose: "주주의 자본을 굴리는 효율성(ROE)과 시장의 가격 평가(PBR)를 비교합니다.",
        action: "구조적 수익성이 높은 우량 기업이 일시적인 불황으로 ROE와 PBR이 동반 폭락했을 때가 훌륭한 매수 기회입니다."
    },
    8: { // 9번 차트
        title: "9. 영업활동현금흐름 대비 재투자 (CAPEX/OCF)",
        purpose: "번 돈 대비 설비투자에 얼마나 과도하게 돈을 쓰는지 자본 배분을 점검합니다.",
        action: "100%를 지속 초과하면 외부 차입이 강제됩니다. 안정적으로 통제되며 잉여현금(FCF)을 축적하는지 확인합니다."
    },
    9: { // 10번 차트
        title: "10. 주가수익비율 (PER) 밴드",
        purpose: "이익(정상화EPS) 기준 현재 주가의 절대적 저평가/고평가 국면을 판단합니다.",
        action: "시클리컬 기업은 이익이 급증해 'PER이 낮아 보일 때'가 고점일 수 있습니다. 10년 중앙값을 활용해 착시를 제거하고 하위 10% 부근에서 매수 기회를 찾습니다."
    },
    10: { // 11번 차트
        title: "11. 주가순자산비율 (PBR) 밴드",
        purpose: "자산(BPS) 기준 현재 주가의 밸류에이션을 점검합니다. (시클리컬 투자의 핵심 지표)",
        action: "자산은 이익보다 변동성이 적어 든든한 기준점이 됩니다. 10년 평균 ROE가 훼손되지 않은 우량주가 역사적 최저점이나 하위 10% 밴드에 도달했을 때 적극적인 매수를 고려합니다."
    },
    11: { // 12번 차트
        title: "12. 주가배당수익률 (Dividend Yield) 밴드",
        purpose: "역사적 배당수익률의 상단/하단 밴드를 통해 주가의 배당 안전마진과 고평가/저평가 구간을 판단합니다.",
        action: "배당수익률이 상위 10% 밴드(고배당 구간)에 도달했을 때는 배당 하방 지지력이 강력한 안전마진 매수 기회입니다. 반대로 하위 10% 밴드(저배당 구간)는 주가 고평가 신호로 활용합니다."
    },
    12: { // 5-1번 차트
        title: "5-1. 연간 배당총액 및 배당성향 (안전성)",
        purpose: "기업의 장기 배당 정책의 지속성과 성장성, 그리고 당기순이익 대비 연간 배당총액 지급 비율(배당성향)을 확인합니다.",
        action: "연간 배당총액이 삭감 없이 꾸준히 유지/증가하는지 확인하고, 배당성향이 과도하게 높아(예: 80% 초과) 이익 체력을 넘어서는 무리한 배당인지, 아니면 실적 기반의 안정적 배당인지 판별합니다. 현재의 고배당수익률이 일시적인지 구조적인지 검증하는 데 필수적입니다."
    },
    13: { // 13번 차트
        title: "13. 실적&주가 히스토리 (TTM 상관관계 분석)",
        purpose: "2016년부터 현재까지 연환산(TTM) 매출액, 영업이익, 당기순이익의 흐름과 주봉주가 간의 장기 동행성 및 피어슨 상관계수(r)를 파악합니다.",
        action: "이 기업의 주가가 외형 성장(매출액), 본업 수익성(영업이익), 최종 이익(당기순이익) 중 어느 지표에 가장 민감하게 동조(상관계수 r 우위)하는지 확인합니다. 핵심 동조 실적(TTM)은 우상향하는데 주가가 일시적으로 하락해 괴리가 벌어진 구간은 훌륭한 매수 기회이며, 실적 뒷받침 없이 주가만 급등한 구간은 과열 경계 신호로 활용합니다."
    },
    valAlign: {
        title: "밸류에이션 밴드 주가 방향성 진단 (PER · PBR · 주가배당수익률)",
        purpose: "6·12·24·36·60개월 및 전체 구간마다 PER·PBR·주가배당수익률 중 어느 밸류에이션 밴드가 주가 방향을 가장 잘 설명하고 추종했는지 정량 판정합니다. [밴드 적합도(추천)] 모드는 ① 펀더멘털 기준가 설명력 R²_band(55%, 1 - Var(ln 지표)/Var(ln 주가))와 ② 밴드 저평가→반등·고평가→조정 평균회귀 적중도(45%)를 0~100점으로 결합해 6개월 DPS 고정 착시·PBR 쏠림·가치함정을 제거합니다. [차트선 동행(r)] 모드는 차트 위 지표선과 주가선의 직접 상관계수(배당수익률은 역방향 -r)를 보여줍니다.",
        action: "1) 상단 6개 기간 카드로 단기(6~12M)와 중장기(24~60M) 주지표가 일관되는지 또는 사이클에 따라 교체되는지 확인하세요. 2) 중앙 배당수익률 1.5% 미만 저배당 종목은 배당 밴드가 1위 판정에서 자동 제외(참고 표기)됩니다. 3) 'PER 역행' 경고가 뜬 구간은 이익 급변으로 PER과 주가가 반대로 움직이는 시클리컬 함정 구간이므로 PBR이나 실적 추이를 우선 점검하세요. 4) 3개 지표 카드를 클릭하면 아래 해당 밴드 차트로 바로 이동해 개별 확인할 수 있습니다."
    }
};

function showChartModal(chartIndex) {
    const info = chartExplanations[chartIndex];
    if (!info) return;
    document.getElementById('chartModalTitle').textContent = info.title;
    document.getElementById('chartModalPurpose').textContent = info.purpose;
    document.getElementById('chartModalAction').textContent = info.action;
    document.getElementById('chartInfoModal').classList.add('show');
}

function closeChartModal() {
    document.getElementById('chartInfoModal').classList.remove('show');
}

document.addEventListener('click', function(e) {
    const modal = document.getElementById('chartInfoModal');
    if (e.target === modal) {
        closeChartModal();
    }
});

const round2 = (val) => (val != null && typeof val === 'number' && !isNaN(val)) ? Math.round(val * 100) / 100 : null;
const round1 = (val) => (val != null && typeof val === 'number' && !isNaN(val)) ? Math.round(val * 10) / 10 : null;
const isValidPositiveNumber = (val) => (val != null && typeof val === 'number' && isFinite(val) && val > 0);

// pandas Series.quantile(q, interpolation='linear')와 동일한 선형 보간 분위수 산출
// (소표본 Annual 모드·단기 확대구간에서 상위 10%가 역사적 최고점과 동일해지는 왜곡 방지)
function calcLinearQuantile(sortedAscVals, q) {
    if (!sortedAscVals || sortedAscVals.length === 0) return null;
    const n = sortedAscVals.length;
    if (n === 1) return sortedAscVals[0];
    const pos = (n - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sortedAscVals[lo];
    return sortedAscVals[lo] + (sortedAscVals[hi] - sortedAscVals[lo]) * (pos - lo);
}

function calcBandStats(rows, key) {
    if (!rows || rows.length === 0) return null;
    const vals = rows
        .map(d => d[key])
        .filter(v => isValidPositiveNumber(v))
        .sort((a, b) => a - b);
    if (vals.length === 0) return null;
    return {
        count: vals.length,
        min: vals[0],
        p10: calcLinearQuantile(vals, 0.1),
        median: calcLinearQuantile(vals, 0.5),
        p90: calcLinearQuantile(vals, 0.9),
        max: vals[vals.length - 1]
    };
}

// 밸류에이션 밴드 환산주가 단일 산출 함수 (음수·0·NaN·Infinity 왜곡 원천 차단)
// - PER: bandVal * 정상화EPS (정상화EPS > 0, bandVal > 0 필수)
// - PBR: bandVal * BPS (BPS > 0, bandVal > 0 필수)
// - 배당수익률: 수정DPS / (bandVal / 100) (수정DPS > 0, bandVal > 0 필수; 고배당=안전마진 저주가, 저배당=고주가)
function calcConvertedPrice(key, row, bandVal) {
    if (!row || !isValidPositiveNumber(bandVal)) return null;
    let rawPrice = null;
    if (key === 'PER') {
        const eps = row['정상화EPS'];
        if (!isValidPositiveNumber(eps)) return null;
        rawPrice = bandVal * eps;
    } else if (key === 'PBR') {
        const bps = row['BPS'];
        if (!isValidPositiveNumber(bps)) return null;
        rawPrice = bandVal * bps;
    } else if (key === '배당수익률') {
        const dps = row['수정DPS'];
        if (!isValidPositiveNumber(dps)) return null;
        rawPrice = dps / (bandVal / 100);
    } else {
        return null;
    }
    if (!isValidPositiveNumber(rawPrice)) return null;
    const rounded = Math.round(rawPrice);
    return rounded > 0 ? rounded : null;
}

window.calcLinearQuantile = calcLinearQuantile;
window.calcBandStats = calcBandStats;
window.calcConvertedPrice = calcConvertedPrice;

function withCorpTag(title) {
    if (!currentDisplayCorpName) return title;
    return `${title} [${currentDisplayCorpName}]`;
}

let currentMode = 'TTM'; // 'TTM' or 'Annual'
let syncBandPeriods = true;
let currentBandMonths = { 9: 'all', 10: 'all', 11: 'all', 13: 'all' };
let currentEpScaleMode = 'multi'; // 'multi' | 'single' | 'norm'
let isSyncingZoom = false;

// 밸류에이션 밴드 방향성 진단 상태
let currentValAlignMode = 'fit'; // 'fit' (밴드 적합도 추천) | 'visual' (차트선 동행 r)
let currentValAlignActivePeriod = 'all'; // 6 | 12 | 24 | 36 | 60 | 'all' | custom number
let currentValAlignRange = null; // { startDate, endDate, months, isFull, isLatestEnd, sourceLabel }
let lastAlignPresetTrigger = { months: null, ts: 0 };
let valDockPinned = true;
let valDockCollapsed = false;
let valPanelOutOfView = false;
let valDockObserver = null;
const VAL_ALIGN_PRESETS = [6, 12, 24, 36, 60, 'all'];
const VAL_ALIGN_MIN_DY = 1.5; // 중앙 배당수익률 1.5% 미만은 저배당 참고(1위 판정 제외)

// 3지표(설명력 R² · 회귀 rev · 선동행 vis) 등급별 색상 클래스
function getValMetricGradeCls(kind, val) {
    if (val == null || isNaN(val)) return '';
    if (kind === 'r2')  return val >= 0.40 ? 'val-num-good' : (val >= 0.10 ? 'val-num-mid' : 'val-num-bad');
    if (kind === 'rev') return val >= 0.30 ? 'val-num-good' : (val >= 0.10 ? 'val-num-mid' : 'val-num-bad');
    if (kind === 'vis') return val >= 0.70 ? 'val-num-good' : (val >= 0.00 ? 'val-num-mid' : 'val-num-bad');
    return '';
}

// 조회구간 내 종료 시점 값의 밴드 백분위 산출 (0=최저평가 ~ 100=최고평가; 배당률은 역방향)
function calcCurrentBandPercentile(slicedRows, colKey, invert = false) {
    if (!slicedRows || slicedRows.length === 0) return { pct: null, curVal: null };
    const vals = [];
    let curVal = null;
    for (let i = 0; i < slicedRows.length; i++) {
        const v = slicedRows[i] ? slicedRows[i][colKey] : null;
        if (v != null && typeof v === 'number' && isFinite(v) && v > 0) {
            vals.push(v);
            curVal = v;
        }
    }
    if (vals.length < 3 || curVal == null) return { pct: null, curVal };
    let leCount = 0;
    for (let i = 0; i < vals.length; i++) {
        if (vals[i] <= curVal) leCount++;
    }
    const rawPct = (leCount / vals.length) * 100;
    const valPct = invert ? (100 - rawPct) : rawPct;
    return { pct: Math.max(0, Math.min(100, Math.round(valPct))), curVal };
}

function formatBandPosText(pct) {
    if (pct == null || isNaN(pct)) return '-';
    return pct <= 50 ? `하위 ${Math.max(1, pct)}%` : `상위 ${Math.max(1, 100 - pct)}%`;
}

// [3지표 품질] × [현재 밴드 백분위] → 5대 패턴 신호등 판정
function classifyValSignal(item, multiHotCount) {
    if (!item || !item.eligible) {
        return { cls: 'sig-muted', text: '참고분리' };
    }
    const r2 = item.r2;
    const rev = item.rev;
    const vis = item.visAligned;
    const fit = item.fitScore;
    const pct = item.curPct;

    if (vis != null && vis < -0.005) {
        return { cls: 'sig-red', text: '⚠️ 역행(폐기)' };
    }
    if ((r2 != null && r2 < -0.005) || (fit != null && fit < 50)) {
        return { cls: 'sig-yellow', text: '🟡 이탈·관망' };
    }
    if (pct != null && pct <= 22) {
        if (r2 != null && r2 >= 0.40 && rev != null && rev >= 0.30 && vis != null && vis >= 0.60) {
            return { cls: 'sig-green', text: '🟢 황금바닥' };
        }
        if (rev != null && rev > 0) {
            return { cls: 'sig-green', text: '🟢🟡 분할매수권' };
        }
        return { cls: 'sig-yellow', text: '🟡 하단주의' };
    }
    if (pct != null && pct >= 85) {
        if (rev != null && rev <= 0 && r2 != null && r2 >= 0.40) {
            return { cls: 'sig-yellow', text: '🟡 리레이팅보유' };
        }
        if (rev != null && rev >= 0.25) {
            return { cls: 'sig-red', text: multiHotCount >= 2 ? '🔴 고무줄천장(수확)' : '🔴 상단과열' };
        }
        return { cls: 'sig-yellow', text: '🟡 상단경계' };
    }
    return { cls: 'sig-blue', text: '⚪ 중립관망' };
}

function calcPearsonCorrelation(arrX, arrY) {
    if (!arrX || !arrY || arrX.length !== arrY.length) return null;
    let pairs = [];
    for (let i = 0; i < arrX.length; i++) {
        let x = arrX[i];
        let y = arrY[i];
        if (x != null && y != null && typeof x === 'number' && typeof y === 'number' && isFinite(x) && isFinite(y)) {
            pairs.push([x, y]);
        }
    }
    if (pairs.length < 3) return null;
    let n = pairs.length;
    let sumX = 0, sumY = 0;
    for (let i = 0; i < n; i++) {
        sumX += pairs[i][0];
        sumY += pairs[i][1];
    }
    let meanX = sumX / n;
    let meanY = sumY / n;
    let num = 0, denX = 0, denY = 0;
    for (let i = 0; i < n; i++) {
        let dx = pairs[i][0] - meanX;
        let dy = pairs[i][1] - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
    }
    if (denX <= 0 || denY <= 0) return null;
    let r = num / Math.sqrt(denX * denY);
    if (!isFinite(r)) return null;
    return Math.max(-1, Math.min(1, r));
}

function formatCorrValue(r) {
    if (r == null || isNaN(r)) return '-';
    let val = (Math.round(r * 100) / 100).toFixed(2);
    return (r > 0 ? '+' : '') + val;
}

function describeCorrStrength(r) {
    if (r == null || isNaN(r)) return '산출불가';
    if (r >= 0.7) return '강한 동행';
    if (r >= 0.4) return '뚜렷한 동행';
    if (r >= 0.2) return '약한 동행';
    if (r > -0.2) return '무상관/독립';
    return '역상관(괴리)';
}

// =========================================================================
// 밸류에이션 밴드 주가 방향성 진단 엔진 (PER / PBR / 주가배당수익률)
// =========================================================================
function calcMedianVal(arr) {
    if (!arr || arr.length === 0) return null;
    const sorted = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function calcVarianceVal(arr) {
    if (!arr || arr.length < 2) return null;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    const mean = sum / arr.length;
    let sq = 0;
    for (let i = 0; i < arr.length; i++) {
        const d = arr[i] - mean;
        sq += d * d;
    }
    return sq / arr.length;
}

function calcBandR2(prices, mults) {
    if (!prices || !mults || prices.length !== mults.length) return null;
    const logP = [];
    const logM = [];
    for (let i = 0; i < prices.length; i++) {
        const p = prices[i];
        const m = mults[i];
        if (p != null && m != null && typeof p === 'number' && typeof m === 'number' && isFinite(p) && isFinite(m) && p > 0 && m > 0) {
            logP.push(Math.log(p));
            logM.push(Math.log(m));
        }
    }
    if (logP.length < 5) return null;
    const vp = calcVarianceVal(logP);
    const vm = calcVarianceVal(logM);
    if (vp == null || vm == null || vp < 1e-12) return null;
    return 1.0 - (vm / vp);
}

function calcBandReversion(prices, mults, invert = false) {
    if (!prices || !mults || prices.length !== mults.length) return null;
    const n = prices.length;
    const h = n <= 32 ? 4 : (n <= 60 ? 8 : 13);
    if (n < h + 6) return null;
    const xs = [];
    const ys = [];
    for (let i = 0; i < n - h; i++) {
        const p0 = prices[i];
        const p1 = prices[i + h];
        const m = mults[i];
        if (
            p0 != null && p1 != null && m != null &&
            typeof p0 === 'number' && typeof p1 === 'number' && typeof m === 'number' &&
            isFinite(p0) && isFinite(p1) && isFinite(m) &&
            p0 > 0 && p1 > 0 && m > 0
        ) {
            xs.push(Math.log(m));
            ys.push(Math.log(p1 / p0));
        }
    }
    if (xs.length < 6) return null;
    const r = calcPearsonCorrelation(xs, ys);
    if (r == null || isNaN(r)) return null;
    return invert ? r : -r;
}

function calcVisualBandCorr(prices, mults, invert = false) {
    if (!prices || !mults || prices.length !== mults.length) return { aligned: null, raw: null };
    const vp = [];
    const vm = [];
    for (let i = 0; i < prices.length; i++) {
        const p = prices[i];
        const m = mults[i];
        if (p != null && m != null && typeof p === 'number' && typeof m === 'number' && isFinite(p) && isFinite(m) && p > 0 && m > 0) {
            vp.push(p);
            vm.push(m);
        }
    }
    if (vp.length < 5) return { aligned: null, raw: null };
    const raw = calcPearsonCorrelation(vp, vm);
    if (raw == null || isNaN(raw)) return { aligned: null, raw: null };
    return { aligned: invert ? -raw : raw, raw };
}

function sliceWeeklyBandByMonths(weeklyData, months) {
    if (!weeklyData || weeklyData.length === 0) {
        return { slice: [], startDate: '', endDate: '', months: 0, isFull: true };
    }
    const firstStr = weeklyData[0].date || `${weeklyData[0].Year}-01-01`;
    const lastStr = weeklyData[weeklyData.length - 1].date || `${weeklyData[weeklyData.length - 1].Year}-12-31`;
    const startAll = new Date(firstStr);
    const endDate = new Date(lastStr);
    const totalMonths = Math.max(1, Math.round((endDate - startAll) / (1000 * 60 * 60 * 24 * 30.4375)));

    if (months === 'all' || !months || months <= 0 || parseInt(months) >= totalMonths) {
        return {
            slice: weeklyData,
            startDate: firstStr,
            endDate: lastStr,
            months: totalMonths,
            isFull: true
        };
    }

    const m = parseInt(months);
    const targetStart = new Date(endDate);
    targetStart.setMonth(targetStart.getMonth() - m);
    let startIdx = weeklyData.findIndex(d => new Date(d.date || `${d.Year}-01-01`) >= targetStart);
    if (startIdx === -1) startIdx = 0;
    const sliced = weeklyData.slice(startIdx);
    return {
        slice: sliced,
        startDate: sliced[0].date || firstStr,
        endDate: sliced[sliced.length - 1].date || lastStr,
        months: m,
        isFull: false
    };
}

function sliceWeeklyBandByDateRange(weeklyData, startDateStr, endDateStr, monthsHint, isFullHint) {
    if (!weeklyData || weeklyData.length === 0) {
        return { slice: [], startDate: '', endDate: '', months: 0, isFull: true };
    }
    if (isFullHint || !startDateStr || !endDateStr) {
        return sliceWeeklyBandByMonths(weeklyData, 'all');
    }
    const sDate = String(startDateStr).length === 4 ? `${startDateStr}-01-01` : String(startDateStr);
    const eDate = String(endDateStr).length === 4 ? `${endDateStr}-12-31` : String(endDateStr);
    let sliced = weeklyData.filter(d => {
        const cur = String(d.date || `${d.Year}-01-01`);
        return cur >= sDate && cur <= eDate;
    });
    if (sliced.length < 5) {
        return sliceWeeklyBandByMonths(weeklyData, monthsHint || 'all');
    }
    const actualStart = sliced[0].date || sDate;
    const actualEnd = sliced[sliced.length - 1].date || eDate;
    const calcM = Math.max(1, Math.round((new Date(actualEnd) - new Date(actualStart)) / (1000 * 60 * 60 * 24 * 30.4375)));
    return {
        slice: sliced,
        startDate: actualStart,
        endDate: actualEnd,
        months: monthsHint || calcM,
        isFull: false
    };
}

function getValAlignGrade(mode, value) {
    if (value == null || isNaN(value)) {
        return { label: '산출불가', cls: 'grade-low' };
    }
    if (mode === 'fit') {
        if (value >= 70) return { label: '강한 적합', cls: 'grade-strong' };
        if (value >= 55) return { label: '양호 동조', cls: 'grade-good' };
        if (value >= 50) return { label: '약한 동조', cls: 'grade-weak' };
        return { label: '밴드 이탈/추세', cls: 'grade-low' };
    }
    if (value >= 0.70) return { label: '강한 동행', cls: 'grade-strong' };
    if (value >= 0.40) return { label: '뚜렷한 동행', cls: 'grade-good' };
    if (value >= 0.20) return { label: '약한 동행', cls: 'grade-weak' };
    return { label: '괴리/역행', cls: 'grade-low' };
}

function evaluateValuationAlignment(slicedRows, mode = currentValAlignMode) {
    const prices = (slicedRows || []).map(d => d['price']);
    const pers = (slicedRows || []).map(d => d['PER']);
    const pbrs = (slicedRows || []).map(d => d['PBR']);
    const dys = (slicedRows || []).map(d => d['배당수익률']);
    const dpss = (slicedRows || []).map(d => d['수정DPS']);

    const validDys = dys.filter(v => v != null && typeof v === 'number' && isFinite(v) && v > 0);
    const dyMedian = calcMedianVal(validDys);
    const dyEligible = (validDys.length >= 5 && dyMedian != null && dyMedian >= VAL_ALIGN_MIN_DY);

    const validDps = dpss.filter(v => v != null && typeof v === 'number' && isFinite(v) && v > 0);
    const dpsMedian = calcMedianVal(validDps);
    const dpsChanged = (
        validDps.length >= 2 &&
        dpsMedian != null &&
        dpsMedian > 0 &&
        ((Math.max(...validDps) - Math.min(...validDps)) / dpsMedian) > 1e-4
    );

    const buildMetric = (key, shortName, fullName, cardId, colorCls, colKey, arr, invert, eligible, excludedReason) => {
        const r2 = calcBandR2(prices, arr);
        const rev = calcBandReversion(prices, arr, invert);
        const vis = calcVisualBandCorr(prices, arr, invert);
        const posInfo = calcCurrentBandPercentile(slicedRows, colKey, invert);

        let fitScore = null;
        if (r2 != null && rev != null && isFinite(r2) && isFinite(rev)) {
            const r2Clipped = Math.max(-1.0, Math.min(1.0, r2));
            const raw = 0.55 * r2Clipped + 0.45 * rev;
            fitScore = round1((raw + 1.0) * 50.0);
        }

        const primaryVal = (mode === 'fit') ? fitScore : vis.aligned;
        const grade = getValAlignGrade(mode, primaryVal);

        return {
            key,
            shortName,
            fullName,
            cardId,
            colorCls,
            colKey,
            invert,
            eligible,
            excludedReason: eligible ? null : excludedReason,
            r2,
            rev,
            fitScore,
            visAligned: vis.aligned,
            visRaw: vis.raw,
            primaryVal,
            grade,
            curPct: posInfo.pct,
            curVal: posInfo.curVal,
            perInversionWarn: (key === 'PER' && vis.raw != null && vis.raw < 0),
            dpsFixedNote: (key === 'DY' && eligible && !dpsChanged),
            dyMedian: key === 'DY' ? dyMedian : null
        };
    };

    const dyExclText = (validDys.length < 5 || dyMedian == null)
        ? '무배당/데이터 부족'
        : `저배당 참고 (중앙 ${round2(dyMedian)}% < ${VAL_ALIGN_MIN_DY}%)`;

    const items = {
        PER: buildMetric('PER', 'PER', '10. PER 밴드', 'perBandCard', 'ind-per', 'PER', pers, false, true, null),
        PBR: buildMetric('PBR', 'PBR', '11. PBR 밴드', 'pbrBandCard', 'ind-pbr', 'PBR', pbrs, false, true, null),
        DY:  buildMetric('DY', '배당수익률', '12. 주가배당수익률 밴드', 'dyBandCard', 'ind-dy', '배당수익률', dys, true, dyEligible, dyExclText)
    };

    const multiHotCount = [items.PER, items.PBR, items.DY].filter(it => it.eligible && it.curPct != null && it.curPct >= 85).length;
    [items.PER, items.PBR, items.DY].forEach(it => {
        it.signal = classifyValSignal(it, multiHotCount);
    });

    const ranked = [items.PER, items.PBR, items.DY]
        .filter(it => it.eligible && it.primaryVal != null && isFinite(it.primaryVal))
        .sort((a, b) => b.primaryVal - a.primaryVal);

    const winner = ranked.length > 0 ? ranked[0] : null;
    const winnerKey = winner ? winner.key : null;

    let summaryNote = '유효한 밸류에이션 시계열이 부족합니다.';
    if (winner) {
        if (mode === 'fit') {
            if (winner.fitScore < 50) {
                summaryNote = `이 구간은 3개 밴드 모두 괴리가 큰 추세/이탈 국면입니다. 상대 우위는 ${winner.shortName}이며 펀더멘털 변화 확인이 필요합니다.`;
            } else if (winner.key === 'PER') {
                summaryNote = '정상화 EPS 기준가가 주가 방향을 가장 밀착 추종하며 PER 밴드 회귀력이 우세합니다.';
            } else if (winner.key === 'PBR') {
                summaryNote = '순자산(BPS) 기준가와 PBR 박스권 회귀력이 주가 흐름을 가장 안정적으로 설명합니다.';
            } else {
                summaryNote = `배당수익률(중앙 ${round2(dyMedian)}%) 하방 지지와 배당 기준가 추종력이 가장 뛰어납니다.`;
            }
        } else {
            if (winner.visAligned < 0.2) {
                summaryNote = '조회 구간에서 3개 지표 모두 주가와 동행성이 낮습니다.';
            } else if (winner.key === 'DY') {
                summaryNote = winner.dpsFixedNote
                    ? '주가 상승 시 배당수익률이 반대로 정확히 움직였습니다. (구간 내 DPS 고정 참고)'
                    : '주가와 배당수익률이 역방향(주가↑ ⇔ 배당률↓)으로 가장 일관되게 연동되었습니다.';
            } else {
                summaryNote = `차트상 ${winner.shortName} 선과 주가 선이 가장 같은 방향으로 정교하게 동행했습니다.`;
            }
        }
    }

    return {
        mode,
        n: (slicedRows || []).length,
        startDate: slicedRows && slicedRows.length > 0 ? (slicedRows[0].date || '') : '',
        endDate: slicedRows && slicedRows.length > 0 ? (slicedRows[slicedRows.length - 1].date || '') : '',
        items,
        winnerKey,
        winner,
        dyMedian,
        dyEligible,
        summaryNote
    };
}

function formatAlignPrimaryValue(mode, val) {
    if (val == null || isNaN(val)) return '-';
    if (mode === 'fit') return `${val.toFixed(1)}점`;
    return `r=${formatCorrValue(val)}`;
}

function calcBarWidthPct(mode, val) {
    if (val == null || isNaN(val)) return 0;
    if (mode === 'fit') return Math.max(2, Math.min(100, val));
    return Math.max(2, Math.min(100, ((val + 1.0) / 2.0) * 100));
}

function updateIndividualBandCardBadges(evalResult, singleChartIndex = null) {
    const mapList = [
        { chartIdx: 9,  key: 'PER', cardId: 'perBandCard', badgeId: 'perAlignBadge' },
        { chartIdx: 10, key: 'PBR', cardId: 'pbrBandCard', badgeId: 'pbrAlignBadge' },
        { chartIdx: 11, key: 'DY',  cardId: 'dyBandCard',  badgeId: 'dyAlignBadge' }
    ];

    mapList.forEach(cfg => {
        if (singleChartIndex != null && cfg.chartIdx !== singleChartIndex) return;
        const card = document.getElementById(cfg.cardId);
        const badge = document.getElementById(cfg.badgeId);
        if (!card || !badge) return;

        if (!evalResult || !evalResult.items || !evalResult.items[cfg.key]) {
            card.classList.remove('band-card-winner');
            badge.className = 'band-align-badge';
            badge.textContent = '';
            return;
        }

        const item = evalResult.items[cfg.key];
        const isWinner = (evalResult.winnerKey === cfg.key);
        const isStrongWinner = isWinner && (
            (evalResult.mode === 'fit' && item.fitScore != null && item.fitScore >= 50) ||
            (evalResult.mode === 'visual' && item.visAligned != null && item.visAligned >= 0.2)
        );

        card.classList.toggle('band-card-winner', isStrongWinner);

        if (!item.eligible) {
            badge.className = 'band-align-badge is-excluded';
            badge.textContent = item.excludedReason || '판정 제외';
            badge.title = '구간 중앙 배당수익률이 1.5% 미만이거나 데이터가 부족해 1위 판정에서 제외되었습니다.';
            return;
        }

        const valStr = formatAlignPrimaryValue(evalResult.mode, item.primaryVal);
        if (isWinner) {
            badge.className = isStrongWinner ? 'band-align-badge is-winner' : 'band-align-badge is-warn';
            const prefix = isStrongWinner ? '★ 현 구간 최적 지표' : '▲ 상대 1위 (이탈 구간)';
            const extra = item.perInversionWarn ? ' · ⚠️ PER역행' : '';
            badge.textContent = `${prefix} · ${valStr}${extra}`;
        } else if (item.perInversionWarn) {
            badge.className = 'band-align-badge is-warn';
            badge.textContent = `⚠️ PER 역행 (r=${formatCorrValue(item.visRaw)}) · ${valStr}`;
        } else {
            badge.className = 'band-align-badge is-normal';
            const label = evalResult.mode === 'fit' ? '적합도' : (cfg.key === 'DY' ? '역동행' : '동행');
            badge.textContent = `${label} ${valStr}`;
        }
        badge.title = evalResult.mode === 'fit'
            ? `밴드 주가 설명력 R²=${item.r2 != null ? formatCorrValue(item.r2) : '-'} / 평균회귀=${item.rev != null ? formatCorrValue(item.rev) : '-'} / 차트동행 r=${item.visRaw != null ? formatCorrValue(item.visRaw) : '-'}`
            : `차트 지표선↔주가 상관계수 (배당수익률은 역방향 -r 기준)`;
    });
}

function renderValuationAlignPanel(activeRangeOverride = null, singleChartIndex = null) {
    const panel = document.getElementById('valAlignPanel');
    const matrixEl = document.getElementById('valPeriodMatrix');
    const detailEl = document.getElementById('valAlignDetail');
    const titleEl = document.getElementById('valAlignTitle');
    const basisEl = document.getElementById('valAlignBasisTag');
    if (!panel || !matrixEl || !detailEl) return;

    const weeklyData = window.cleanWeeklyBandData;
    if (!weeklyData || weeklyData.length < 5) {
        panel.style.display = 'none';
        updateValStickyDockVisibility();
        updateIndividualBandCardBadges(null);
        return;
    }

    panel.style.display = 'block';
    if (titleEl) {
        titleEl.textContent = withCorpTag('🎯 밸류에이션 밴드 주가 방향성 진단');
    }
    if (basisEl) {
        basisEl.textContent = currentMode === 'Annual'
            ? '주봉(TTM) 기준 산출 · 저배당 <1.5% 참고분리'
            : '주봉(TTM) 기준 · 저배당 <1.5% 참고분리';
    }

    // 모드 토글 버튼 활성 상태 동기화
    const modeBtns = document.getElementById('valAlignModeBtns');
    if (modeBtns) {
        modeBtns.querySelectorAll('.btn-period').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === currentValAlignMode);
        });
    }

    // 1. 6개 표준 기간(6·12·24·36·60개월·전체) 매트릭스 일괄 산출 및 렌더링
    let matrixHtml = '';
    VAL_ALIGN_PRESETS.forEach(p => {
        const slicedObj = sliceWeeklyBandByMonths(weeklyData, p);
        const res = evaluateValuationAlignment(slicedObj.slice, currentValAlignMode);
        const isActive = (String(currentValAlignActivePeriod) === String(p));
        const pLabel = p === 'all' ? '전체' : `${p}개월`;
        const w = res.winner;
        const indCls = w ? w.colorCls : 'ind-none';
        const indText = w ? (w.key === 'DY' ? '배당수익률' : w.shortName) : '산출불가';
        const scoreText = w ? formatAlignPrimaryValue(currentValAlignMode, w.primaryVal) : '-';
        const gradeCls = w ? w.grade.cls : 'grade-low';
        const gradeText = w ? w.grade.label : '데이터 부족';
        const argStr = p === 'all' ? "'all'" : p;

        matrixHtml += `
            <button type="button" class="val-period-chip ${isActive ? 'active' : ''}" onclick="selectAlignPeriod(${argStr})" title="${pLabel} 구간 클릭 시 아래 밸류에이션 차트가 해당 기간으로 이동합니다.">
                <div class="val-chip-top">
                    <span class="val-chip-period">${pLabel}</span>
                    <span class="val-chip-grade-dot ${gradeCls}" title="${gradeText}"></span>
                </div>
                <div class="val-chip-winner">
                    <span class="val-ind-pill ${indCls}">${isActive ? '★ ' : ''}${indText}</span>
                    <span class="val-chip-score">${scoreText}</span>
                </div>
                <div class="val-chip-sub">${gradeText}</div>
            </button>
        `;
    });
    matrixEl.innerHTML = matrixHtml;

    // 2. 현재 조회구간 상세 분석 산출
    let activeSliceObj;
    if (activeRangeOverride && activeRangeOverride.slice) {
        activeSliceObj = activeRangeOverride;
    } else if (currentValAlignRange && !currentValAlignRange.isFull && currentValAlignRange.startDate && currentValAlignRange.endDate) {
        activeSliceObj = sliceWeeklyBandByDateRange(
            weeklyData,
            currentValAlignRange.startDate,
            currentValAlignRange.endDate,
            currentValAlignRange.months,
            false
        );
    } else {
        activeSliceObj = sliceWeeklyBandByMonths(weeklyData, currentValAlignActivePeriod);
    }

    const activeRes = evaluateValuationAlignment(activeSliceObj.slice, currentValAlignMode);
    const latestAllDate = String(weeklyData[weeklyData.length - 1].date || `${weeklyData[weeklyData.length - 1].Year}-12-31`);
    const isLatestEnd = activeSliceObj.isFull || !activeRes.endDate || String(activeRes.endDate) >= latestAllDate;
    const periodPrefix = activeSliceObj.isFull ? '전체' : (isLatestEnd ? '최근' : '과거');
    const periodText = `${periodPrefix} ${activeSliceObj.months}개월`;
    const dateRangeText = (activeRes.startDate && activeRes.endDate)
        ? `${activeRes.startDate} ~ ${activeRes.endDate}`
        : '';
    const sourceLabel = (currentValAlignRange && currentValAlignRange.sourceLabel && !syncBandPeriods)
        ? currentValAlignRange.sourceLabel
        : '';

    const w = activeRes.winner;
    const winnerHeadlineHtml = w
        ? `<span class="val-headline-winner val-ind-pill ${w.colorCls}">★ ${w.fullName} (${formatAlignPrimaryValue(currentValAlignMode, w.primaryVal)})</span>
           <span class="val-grade-pill ${w.grade.cls}">${w.grade.label}</span>`
        : `<span class="val-headline-winner val-ind-pill ind-none">산출 불가</span>`;

    const renderMetricCard = (item) => {
        const isWinner = (activeRes.winnerKey === item.key);
        const barPct = item.eligible ? calcBarWidthPct(currentValAlignMode, item.primaryVal) : 0;
        const tags = [];
        if (isWinner) {
            tags.push(`<span class="val-tag-winner">★ 1위</span>`);
        }
        if (!item.eligible) {
            tags.push(`<span class="val-tag-muted">${item.excludedReason}</span>`);
        } else if (item.dpsFixedNote) {
            tags.push(`<span class="val-tag-muted">구간 DPS 고정</span>`);
        }
        if (item.perInversionWarn) {
            tags.push(`<span class="val-tag-warn">⚠️ PER 역행 (r=${formatCorrValue(item.visRaw)})</span>`);
        }

        const r2Str = item.r2 != null ? formatCorrValue(item.r2) : '-';
        const revStr = item.rev != null ? formatCorrValue(item.rev) : '-';
        const visLabel = item.key === 'DY' ? '역동행' : '선동행';
        const visStr = item.visAligned != null ? formatCorrValue(item.visAligned) : '-';
        const r2Cls = getValMetricGradeCls('r2', item.r2);
        const revCls = getValMetricGradeCls('rev', item.rev);
        const visCls = getValMetricGradeCls('vis', item.visAligned);

        let subMetricsStr = '';
        if (currentValAlignMode === 'fit') {
            subMetricsStr = `설명력 R² <b class="${r2Cls}">${r2Str}</b> · 회귀 <b class="${revCls}">${revStr}</b> · ${visLabel} <b class="${visCls}">${visStr}</b>`;
        } else {
            const visFullLbl = item.key === 'DY' ? '역동행(-r)' : `동행(r)`;
            const fitRef = item.fitScore != null ? `${item.fitScore.toFixed(1)}점` : '-';
            subMetricsStr = `${visFullLbl} <b class="${visCls}">${visStr}</b> · R² <b class="${r2Cls}">${r2Str}</b> · 회귀 <b class="${revCls}">${revStr}</b> · 적합도 <b>${fitRef}</b>`;
        }
        if (item.key === 'DY' && item.dyMedian != null) {
            subMetricsStr += ` · 중앙DY ${round2(item.dyMedian)}%`;
        }

        const scoreDisplay = item.eligible
            ? formatAlignPrimaryValue(currentValAlignMode, item.primaryVal)
            : (item.primaryVal != null ? `${formatAlignPrimaryValue(currentValAlignMode, item.primaryVal)} (참고)` : '제외');

        const unit = item.key === 'DY' ? '%' : '배';
        const curValStr = item.curVal != null ? `${round2(item.curVal)}${unit}` : '-';
        const posLabel = isLatestEnd ? '현재' : '구간말';
        const sig = item.signal || { cls: 'sig-muted', text: '-' };

        return `
            <div class="val-metric-card ${item.colorCls} ${isWinner ? 'is-winner' : ''} ${!item.eligible ? 'is-excluded' : ''}" onclick="scrollToBandCard('${item.cardId}')" title="클릭하면 아래 ${item.fullName} 차트로 이동합니다.">
                <div class="val-metric-top">
                    <span class="val-metric-name">${item.fullName} ${tags.join(' ')}</span>
                    <span class="val-metric-score">${scoreDisplay}</span>
                </div>
                <div class="val-metric-bar-track">
                    <div class="val-metric-bar-fill ${item.eligible ? item.colorCls : 'ind-none'}" style="width:${barPct}%;"></div>
                </div>
                <div class="val-metric-sub">
                    <span>${subMetricsStr}</span>
                    <span class="val-metric-jump">차트 이동 ↘</span>
                </div>
                <div class="val-metric-pos-row">
                    <span>${posLabel} <b>${curValStr}</b> (${formatBandPosText(item.curPct)})</span>
                    <span class="val-sig-badge ${sig.cls}">${sig.text}</span>
                </div>
            </div>
        `;
    };

    detailEl.innerHTML = `
        <div class="val-detail-headline">
            <div class="val-headline-main">
                <span class="val-headline-period">현재 선택 (${periodText}${dateRangeText ? ' · ' + dateRangeText : ''}${sourceLabel ? ' · ' + sourceLabel : ''}) 최적 주지표:</span>
                ${winnerHeadlineHtml}
            </div>
            <span class="val-headline-note">${activeRes.summaryNote}</span>
        </div>
        <div class="val-metric-grid">
            ${renderMetricCard(activeRes.items.PER)}
            ${renderMetricCard(activeRes.items.PBR)}
            ${renderMetricCard(activeRes.items.DY)}
        </div>
    `;

    // 2.5 상단 슬림 고정 바(Sticky Compact Dock) 실시간 동기화
    renderValStickyDock(activeRes, periodText, dateRangeText, sourceLabel, isLatestEnd);
    initValStickyDockObserver();

    // 3. 개별 밴드 카드(10·11·12번) 툴바 배지 및 1위 카드 강조 갱신
    if (!syncBandPeriods && singleChartIndex == null) {
        [9, 10, 11].forEach(cIdx => {
            const ownMonths = currentBandMonths[cIdx] || 'all';
            const ownSlice = sliceWeeklyBandByMonths(weeklyData, ownMonths);
            const ownRes = evaluateValuationAlignment(ownSlice.slice, currentValAlignMode);
            updateIndividualBandCardBadges(ownRes, cIdx);
        });
    } else {
        updateIndividualBandCardBadges(activeRes, singleChartIndex);
    }
}

function renderValStickyDock(activeRes, periodText, dateRangeText, sourceLabel, isLatestEnd) {
    const dock = document.getElementById('valStickyDock');
    const titleEl = document.getElementById('valDockTitle');
    const periodEl = document.getElementById('valDockPeriod');
    const winnerEl = document.getElementById('valDockWinner');
    const cardsEl = document.getElementById('valDockCards');
    const presetsEl = document.getElementById('valDockPresetBtns');
    if (!dock || !cardsEl) return;

    if (!activeRes || !activeRes.items) {
        dock.classList.remove('is-visible');
        return;
    }

    if (titleEl) titleEl.textContent = withCorpTag('🎯 방향성 진단');
    if (periodEl) {
        const srcSuffix = sourceLabel ? ` · ${sourceLabel}` : '';
        periodEl.textContent = `${periodText}${dateRangeText ? ' (' + dateRangeText + ')' : ''}${srcSuffix}`;
    }
    if (winnerEl) {
        const w = activeRes.winner;
        winnerEl.textContent = w
            ? `★ ${w.fullName} (${formatAlignPrimaryValue(activeRes.mode, w.primaryVal)})`
            : '산출 불가';
    }
    if (presetsEl) {
        presetsEl.querySelectorAll('.btn-period').forEach(btn => {
            const p = btn.dataset.p;
            const isAct = isLatestEnd && String(currentValAlignActivePeriod) === String(p);
            btn.classList.toggle('active', isAct);
        });
    }

    const order = [activeRes.items.PER, activeRes.items.PBR, activeRes.items.DY];
    cardsEl.innerHTML = order.map(item => {
        const isW = activeRes.winnerKey === item.key;
        const shortLbl = item.key === 'DY' ? '배당률' : item.shortName;
        const visLbl = item.key === 'DY' ? '역동행' : '선동행';
        const scoreStr = item.eligible
            ? formatAlignPrimaryValue(activeRes.mode, item.primaryVal)
            : (item.primaryVal != null ? `${formatAlignPrimaryValue(activeRes.mode, item.primaryVal)}(참고)` : '제외');
        const r2Str = item.r2 != null ? formatCorrValue(item.r2) : '-';
        const revStr = item.rev != null ? formatCorrValue(item.rev) : '-';
        const visStr = item.visAligned != null ? formatCorrValue(item.visAligned) : '-';
        const r2Cls = getValMetricGradeCls('r2', item.r2);
        const revCls = getValMetricGradeCls('rev', item.rev);
        const visCls = getValMetricGradeCls('vis', item.visAligned);
        const sig = item.signal || { cls: 'sig-muted', text: '-' };
        const unit = item.key === 'DY' ? '%' : '배';
        const curValStr = item.curVal != null ? `${round2(item.curVal)}${unit}` : '-';

        return `
            <div class="val-dock-mini ${isW ? 'is-winner' : ''} ${!item.eligible ? 'is-excluded' : ''}" onclick="scrollToBandCard('${item.cardId}')" title="${item.fullName} 차트로 한 화면 맞춤 이동">
                <div class="val-dock-mini-r1">
                    <span>
                        <span class="val-dock-mini-name">${isW ? '★ ' : ''}${shortLbl}</span>
                        <span class="val-dock-mini-score">${scoreStr}</span>
                    </span>
                    <span class="val-sig-badge ${sig.cls}">${sig.text}</span>
                </div>
                <div class="val-dock-mini-r2">
                    <span>R² <b class="${r2Cls}">${r2Str}</b> · 회귀 <b class="${revCls}">${revStr}</b> · ${visLbl} <b class="${visCls}">${visStr}</b></span>
                    <span class="val-dock-pos">${curValStr} (${formatBandPosText(item.curPct)})</span>
                </div>
            </div>
        `;
    }).join('');

    updateValStickyDockVisibility();
    syncValDockHeight();
}

function updateValStickyDockVisibility() {
    const dock = document.getElementById('valStickyDock');
    const tabVal = document.getElementById('tab-valuation');
    const panel = document.getElementById('valAlignPanel');
    if (!dock) return;

    const isValTabVisible = !!(tabVal && tabVal.style.display !== 'none' && panel && panel.style.display !== 'none');
    const hasData = !!(window.cleanWeeklyBandData && window.cleanWeeklyBandData.length >= 5);
    const shouldShow = isValTabVisible && hasData && valPanelOutOfView && valDockPinned;

    dock.classList.toggle('is-visible', shouldShow);
    document.body.classList.toggle('val-dock-unpinned', !valDockPinned);
}

function syncValDockHeight() {
    const dock = document.getElementById('valStickyDock');
    if (!dock) return;
    const h = dock.offsetHeight || (valDockCollapsed ? 38 : 92);
    document.documentElement.style.setProperty('--val-dock-h', `${h}px`);
}

function initValStickyDockObserver() {
    if (valDockObserver) return;
    const panel = document.getElementById('valAlignPanel');
    if (!panel || typeof IntersectionObserver === 'undefined') return;
    // 풀 패널의 하단부가 화면 최상단(120px 이내)만 남았을 때(예: 10. PER 밴드로 이동 직후)도 즉시 슬림 고정 바 표시
    valDockObserver = new IntersectionObserver((entries) => {
        valPanelOutOfView = !entries[0].isIntersecting;
        updateValStickyDockVisibility();
    }, { rootMargin: '-120px 0px 0px 0px', threshold: 0.01 });
    valDockObserver.observe(panel);
}

function toggleValDockPin() {
    valDockPinned = !valDockPinned;
    const dockBtn = document.getElementById('valDockPinBtn');
    const topBtn = document.getElementById('valTopPinBtn');
    if (dockBtn) {
        dockBtn.textContent = valDockPinned ? '📌 고정 ON' : '📌 고정 OFF';
        dockBtn.classList.toggle('active', valDockPinned);
    }
    if (topBtn) {
        topBtn.textContent = valDockPinned ? '📌 상단 고정 ON' : '📌 상단 고정 OFF';
        topBtn.classList.toggle('active', valDockPinned);
    }
    updateValStickyDockVisibility();
    syncValDockHeight();
    setTimeout(() => {
        charts.forEach(c => c && c.resize());
    }, 60);
}

function toggleValDockCollapse() {
    valDockCollapsed = !valDockCollapsed;
    const dock = document.getElementById('valStickyDock');
    const btn = document.getElementById('valDockCollapseBtn');
    if (dock) dock.classList.toggle('is-collapsed', valDockCollapsed);
    if (btn) btn.textContent = valDockCollapsed ? '펼치기 ▼' : '접기 ▲';
    syncValDockHeight();
    setTimeout(() => {
        charts.forEach(c => c && c.resize());
    }, 60);
}

window.updateValStickyDockVisibility = updateValStickyDockVisibility;
window.syncValDockHeight = syncValDockHeight;
window.toggleValDockPin = toggleValDockPin;
window.toggleValDockCollapse = toggleValDockCollapse;

function setValAlignMode(mode) {
    if (mode !== 'fit' && mode !== 'visual') return;
    currentValAlignMode = mode;
    renderValuationAlignPanel();
}

function selectAlignPeriod(months) {
    currentValAlignActivePeriod = months;
    currentValAlignRange = null;
    lastAlignPresetTrigger = { months, ts: Date.now() };
    // 상단 통합 패널에서 기간 선택 시 3개 밸류에이션 밴드(및 연동 시 13번)를 즉시 맞춤
    if (syncBandPeriods) {
        setBandPeriod(9, months, false);
    } else {
        setBandPeriod(9, months, true);
        setBandPeriod(10, months, true);
        setBandPeriod(11, months, true);
        renderValuationAlignPanel();
    }
}

function scrollToBandCard(cardId) {
    const el = document.getElementById(cardId);
    if (!el) return;
    syncValDockHeight();
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('band-card-flash');
    void el.offsetWidth; // reflow to restart animation
    el.classList.add('band-card-flash');
}

window.setValAlignMode = setValAlignMode;
window.selectAlignPeriod = selectAlignPeriod;
window.scrollToBandCard = scrollToBandCard;

function enrichHistoryDataWithTTM(bandData, ttmData) {
    if (!bandData || bandData.length === 0) return [];
    let ttmMap = {};
    if (ttmData && ttmData.length > 0) {
        ttmData.forEach(t => {
            if (t.Year != null && t.Quarter != null) {
                ttmMap[`${t.Year}_${t.Quarter}`] = t;
            }
        });
    }
    let fallbackTtm = (ttmData && ttmData.length > 0) ? ttmData[0] : null;
    return bandData.map(row => {
        let copy = { ...row };
        let key = `${copy.Year}_${copy.Quarter}`;
        let matched = ttmMap[key] || null;
        if (matched) fallbackTtm = matched;
        let src = matched || fallbackTtm;
        if ((copy['매출액'] === undefined || copy['매출액'] === null) && src) {
            copy['매출액'] = src['매출액'];
        }
        if ((copy['영업이익'] === undefined || copy['영업이익'] === null) && src) {
            copy['영업이익'] = src['영업이익'];
        }
        if ((copy['당기순이익'] === undefined || copy['당기순이익'] === null) && src) {
            copy['당기순이익'] = src['당기순이익'];
        }
        if ((copy['이익률'] === undefined || copy['이익률'] === null) && src) {
            copy['이익률'] = src['이익률'];
        }
        if ((copy['당기순이익률'] === undefined || copy['당기순이익률'] === null) && src) {
            copy['당기순이익률'] = src['당기순이익률'];
        }
        return copy;
    });
}

function setEpScaleMode(mode) {
    currentEpScaleMode = mode;
    let container = document.getElementById('epScaleModeBtns');
    if (container) {
        container.querySelectorAll('.btn-period').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });
    }
    if (typeof window.renderEpHistoryChart === 'function') {
        let chart = charts[13];
        let prevStart = 0, prevEnd = 100;
        if (chart) {
            let opt = chart.getOption();
            if (opt && opt.dataZoom && opt.dataZoom[0]) {
                prevStart = opt.dataZoom[0].start;
                prevEnd = opt.dataZoom[0].end;
            }
        }
        window.renderEpHistoryChart(prevStart, prevEnd);
        if (typeof window.updateBandChart === 'function') {
            window.updateBandChart(13);
        }
    }
}
window.setEpScaleMode = setEpScaleMode;

function toggleSyncBands(checked) {
    syncBandPeriods = checked;
    let syncCb = document.getElementById('syncBandCheckbox');
    if (syncCb) syncCb.checked = checked;
    if (syncBandPeriods) {
        let perMonths = currentBandMonths[9] || 'all';
        currentValAlignActivePeriod = perMonths;
        currentValAlignRange = null;
        lastAlignPresetTrigger = { months: perMonths, ts: Date.now() };
        setBandPeriod(10, perMonths, true);
        setBandPeriod(11, perMonths, true);
        setBandPeriod(13, perMonths, true);
        renderValuationAlignPanel();
    }
}

function setBandPeriod(chartIndex, months, fromSync = false) {
    let bandData = (chartIndex === 13 && window.currentHistoryData && window.currentHistoryData.length > 0)
        ? window.currentHistoryData
        : window.currentBandData;
    if (!bandData || bandData.length === 0) return;
    
    currentBandMonths[chartIndex] = months;
    
    let lastItem = bandData[bandData.length - 1];
    let lastDateStr = lastItem.date || (lastItem.Year ? `${lastItem.Year}-12-31` : null);
    let endDate = lastDateStr ? new Date(lastDateStr) : new Date();
    
    let firstItem = bandData[0];
    let firstDateStr = firstItem.date || (firstItem.Year ? `${firstItem.Year}-01-01` : null);
    let startDateAll = firstDateStr ? new Date(firstDateStr) : new Date();
    let totalMonths = Math.max(1, Math.round((endDate - startDateAll) / (1000 * 60 * 60 * 24 * 30.4375)));

    let startPercent = 0;
    let endPercent = 100;
    let startIdx = 0;
    let endIdx = bandData.length - 1;
    let isFull = false;
    let effectiveMonths = totalMonths;

    if (months === 'all' || !months || months <= 0 || parseInt(months) >= totalMonths) {
        startPercent = 0;
        endPercent = 100;
        startIdx = 0;
        isFull = true;
        effectiveMonths = totalMonths;
    } else {
        let m = parseInt(months);
        effectiveMonths = m;
        let targetStartDate = new Date(endDate);
        targetStartDate.setMonth(targetStartDate.getMonth() - m);
        
        startIdx = bandData.findIndex(d => {
            let cur = new Date(d.date || `${d.Year}-01-01`);
            return cur >= targetStartDate;
        });
        if (startIdx === -1) startIdx = 0;
        startPercent = (startIdx / Math.max(1, bandData.length - 1)) * 100;
        endPercent = 100;
    }
    
    let chart = charts[chartIndex];
    if (chart) {
        chart.setOption({
            dataZoom: [
                { type: 'inside', start: startPercent, end: endPercent },
                { type: 'slider', start: startPercent, end: endPercent }
            ]
        });
        
        if (typeof window.updateBandChart === 'function') {
            window.updateBandChart(chartIndex);
        }
    }
    
    let actualStart = bandData[startIdx].date || bandData[startIdx].Year;
    let actualEnd = bandData[endIdx].date || bandData[endIdx].Year;
    updateBandPeriodUI(chartIndex, effectiveMonths, actualStart, actualEnd, isFull);
    
    // 밸류에이션 밴드 방향성 진단 패널 및 개별 카드 배지 실시간 동기화
    if (!fromSync) {
        let resolvedPeriod = isFull ? 'all' : effectiveMonths;
        lastAlignPresetTrigger = { months: resolvedPeriod, ts: Date.now() };
        currentValAlignActivePeriod = resolvedPeriod;
        currentValAlignRange = null;
        let singleIdx = (!syncBandPeriods && (chartIndex === 9 || chartIndex === 10 || chartIndex === 11)) ? chartIndex : null;
        renderValuationAlignPanel(null, singleIdx);
    }

    // 동기화 처리 (9, 10, 11, 13번 밸류에이션 차트)
    if (syncBandPeriods && !fromSync) {
        [9, 10, 11, 13].forEach(targetIndex => {
            if (targetIndex !== chartIndex) {
                setBandPeriod(targetIndex, months, true);
            }
        });
    }
}

function applyCustomMonths(chartIndex) {
    let inputId = chartIndex === 9 ? 'perMonthsInput'
        : (chartIndex === 10 ? 'pbrMonthsInput'
        : (chartIndex === 11 ? 'dyMonthsInput' : 'epMonthsInput'));
    let input = document.getElementById(inputId);
    if (!input || !input.value) return;
    let val = parseInt(input.value.trim());
    if (isNaN(val) || val <= 0) {
        alert("1 이상의 개월 수를 입력해주세요.");
        return;
    }
    setBandPeriod(chartIndex, val);
}

function updateBandPeriodUI(chartIndex, effectiveMonths, startDateStr, endDateStr, isFull, isLatestEnd = true) {
    let prefix = chartIndex === 9 ? 'per'
        : (chartIndex === 10 ? 'pbr'
        : (chartIndex === 11 ? 'dy' : 'ep'));
    let badge = document.getElementById(`${prefix}PeriodBadge`);
    let input = document.getElementById(`${prefix}MonthsInput`);
    let presetContainer = document.getElementById(`${prefix}PresetBtns`);
    
    if (badge) {
        if (isFull) {
            badge.textContent = `조회기간: 전체 ${effectiveMonths}개월 (${startDateStr} ~ ${endDateStr})`;
        } else {
            let lbl = isLatestEnd ? '최근' : '과거';
            badge.textContent = `조회기간: ${lbl} ${effectiveMonths}개월 (${startDateStr} ~ ${endDateStr})`;
        }
    }
    
    if (input) {
        input.value = isFull ? '' : effectiveMonths;
    }
    
    if (presetContainer) {
        let buttons = presetContainer.querySelectorAll('.btn-period');
        buttons.forEach(btn => {
            let onclickText = btn.getAttribute('onclick') || '';
            if (isFull && onclickText.includes("'all'")) {
                btn.classList.add('active');
            } else if (!isFull && isLatestEnd && onclickText.includes(`, ${effectiveMonths})`)) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }
}

// --- 12. 주가배당수익률 밴드 기준연도 배당 시뮬레이션 상태 및 함수 ---
let isDySimActive = false;
let selectedDySimYear = null;
let originalBandDataBackup = null;

function populateDySimYears() {
    const toggleBtn = document.getElementById('dySimToggleBtn');
    const select = document.getElementById('dySimYearSelect');
    const controls = document.getElementById('dySimControls');
    const badge = document.getElementById('dySimBadge');
    if (!select) return;

    // 시뮬레이션 상태 초기화
    isDySimActive = false;
    selectedDySimYear = null;
    originalBandDataBackup = null;
    if (toggleBtn) {
        toggleBtn.classList.remove('active');
        toggleBtn.style.display = 'none';
    }
    if (controls) controls.style.display = 'none';
    if (badge) badge.textContent = '';
    select.innerHTML = '';

    if (!globalChartData || !globalChartData.annual_data || globalChartData.annual_data.length === 0) {
        return;
    }

    // 배당금 또는 수정DPS가 0보다 큰 연도 추출 (내림차순 정렬)
    let divYears = globalChartData.annual_data
        .filter(d => (d['수정DPS'] && d['수정DPS'] > 0) || (d['배당금'] && d['배당금'] > 0))
        .map(d => ({
            year: d.Year,
            dps: d['수정DPS'] || (d['현재주식수'] > 0 ? d['배당금'] / d['현재주식수'] : 0)
        }))
        .sort((a, b) => b.year - a.year);

    if (divYears.length === 0) {
        return; // 배당 이력이 없는 기업의 경우 버튼 숨김 유지
    }

    if (toggleBtn) toggleBtn.style.display = 'inline-block';

    divYears.forEach(item => {
        let opt = document.createElement('option');
        opt.value = item.year;
        opt.textContent = `${item.year}년 (DPS: ${Math.round(item.dps).toLocaleString()}원)`;
        select.appendChild(opt);
    });

    select.selectedIndex = 0;
    selectedDySimYear = divYears[0].year;
}

function toggleDySimulation() {
    isDySimActive = !isDySimActive;
    const toggleBtn = document.getElementById('dySimToggleBtn');
    const controls = document.getElementById('dySimControls');

    if (isDySimActive) {
        if (toggleBtn) toggleBtn.classList.add('active');
        if (controls) controls.style.display = 'flex';

        const select = document.getElementById('dySimYearSelect');
        if (select && select.value) {
            selectedDySimYear = parseInt(select.value);
        }
        applyDySimulation();
    } else {
        if (toggleBtn) toggleBtn.classList.remove('active');
        if (controls) controls.style.display = 'none';
        restoreOriginalDyBand();
    }
}

function onDySimYearChange() {
    const select = document.getElementById('dySimYearSelect');
    if (!select) return;
    selectedDySimYear = parseInt(select.value);
    if (isDySimActive) {
        applyDySimulation();
    }
}

function applyDySimulation() {
    if (!window.currentBandData || window.currentBandData.length === 0) return;
    if (!globalChartData || !globalChartData.annual_data) return;

    // 1. 원본 데이터 최초 1회 백업
    if (!originalBandDataBackup) {
        originalBandDataBackup = JSON.parse(JSON.stringify(window.currentBandData));
    }

    // 2. 선택된 연도의 수정DPS 찾기
    let targetAnnual = globalChartData.annual_data.find(d => d.Year == selectedDySimYear);
    if (!targetAnnual) return;
    let simDPS = targetAnnual['수정DPS'] || (targetAnnual['현재주식수'] > 0 ? targetAnnual['배당금'] / targetAnnual['현재주식수'] : 0);
    if (!simDPS || simDPS <= 0) return;

    // 3. 백업 데이터로부터 항상 깨끗하게 시작 (누적 오염 방지)
    let bandData = JSON.parse(JSON.stringify(originalBandDataBackup));
    window.currentBandData = bandData;

    // 4. [옵션 B 확정] 오직 맨 마지막 최신 시점(현재 주가) 1개 포인트만 simDPS 기준으로 계산
    let lastIdx = bandData.length - 1;
    let latestPrice = bandData[lastIdx]['price'];
    bandData[lastIdx]['수정DPS'] = simDPS;
    if (latestPrice && latestPrice > 0) {
        bandData[lastIdx]['배당수익률'] = (simDPS / latestPrice) * 100;
    }

    // 5. 최신 시뮬레이션 배당수익률
    let latestSimDY = (simDPS / latestPrice) * 100;

    // 6. UI 상태 배지 업데이트
    let badge = document.getElementById('dySimBadge');
    if (badge) {
        badge.textContent = `${selectedDySimYear}년 배당(DPS: ${Math.round(simDPS).toLocaleString()}원) 반영 → 최신 배당수익률: ${round2(latestSimDY)}%`;
    }

    // 7. 차트 12 업데이트
    let chart = charts[11];
    if (chart) {
        let useAnnualBand = (currentMode === 'Annual' && globalChartData.annual_band_data && globalChartData.annual_band_data.length > 0);
        let bandLabel = useAnnualBand ? '(연간/연말종가)' : '(TTM/주말종가)';
        let currentPriceFormatted = latestPrice ? latestPrice.toLocaleString() : '-';

        let dyStats = calcBandStats(bandData, '배당수익률');
        let targetMax = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.max : null);
        let targetP90 = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.p90 : null);
        let targetP10 = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.p10 : null);
        let targetMin = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.min : null);

        chart.setOption({
            title: {
                text: withCorpTag(`12. 주가배당수익률 (Dividend Yield) 밴드 ${bandLabel} [시뮬레이션: ${selectedDySimYear}년 DPS ${Math.round(simDPS).toLocaleString()}원 반영, 최신 수익률: ${round2(latestSimDY)}%] (현재 주가: ${currentPriceFormatted}원)`),
                left: 'center',
                top: 0,
                triggerEvent: true
            },
            series: [
                {}, {}, {}, {}, {},
                { data: bandData.map(d => round2(d['배당수익률'])) }, // 5: 배당수익률
                {}, // 6: 주가
                { data: bandData.map(targetMax) }, // 7: 역사적 최고점 환산주가 (안전마진)
                { data: bandData.map(targetP90) }, // 8: 상위 10% 환산주가 (안전마진)
                { data: bandData.map(targetP10) }, // 9: 하위 10% 환산주가 (저배당)
                { data: bandData.map(targetMin) }  // 10: 역사적 최저점 환산주가 (저배당)
            ]
        });

        if (typeof window.updateBandChart === 'function') {
            window.updateBandChart(11);
        }
    }
}

function restoreOriginalDyBand() {
    if (!originalBandDataBackup) return;

    // 1. 원본 데이터로 100% 완전 원복
    window.currentBandData = JSON.parse(JSON.stringify(originalBandDataBackup));
    originalBandDataBackup = null;
    let bandData = window.currentBandData;

    let lastIdx = bandData.length - 1;
    let latestPrice = bandData[lastIdx]['price'];

    // 2. UI 배지 초기화
    let badge = document.getElementById('dySimBadge');
    if (badge) badge.textContent = '';

    // 3. 차트 12 원복
    let chart = charts[11];
    if (chart) {
        let useAnnualBand = (currentMode === 'Annual' && globalChartData.annual_band_data && globalChartData.annual_band_data.length > 0);
        let bandLabel = useAnnualBand ? '(연간/연말종가)' : '(TTM/주말종가)';
        let currentPriceFormatted = latestPrice ? latestPrice.toLocaleString() : '-';

        let dyStats = calcBandStats(bandData, '배당수익률');
        let targetMax = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.max : null);
        let targetP90 = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.p90 : null);
        let targetP10 = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.p10 : null);
        let targetMin = d => calcConvertedPrice('배당수익률', d, dyStats ? dyStats.min : null);

        chart.setOption({
            title: {
                text: withCorpTag(`12. 주가배당수익률 (Dividend Yield) 밴드 ${bandLabel} (현재 주가: ${currentPriceFormatted}원)`),
                left: 'center',
                top: 0,
                triggerEvent: true
            },
            series: [
                {}, {}, {}, {}, {},
                { data: bandData.map(d => round2(d['배당수익률'])) },
                {},
                { data: bandData.map(targetMax) },
                { data: bandData.map(targetP90) },
                { data: bandData.map(targetP10) },
                { data: bandData.map(targetMin) }
            ]
        });

        if (typeof window.updateBandChart === 'function') {
            window.updateBandChart(11);
        }
    }
}

window.toggleDySimulation = toggleDySimulation;
window.onDySimYearChange = onDySimYearChange;

// --- 검색창 실시간 자동완성(기업명/종목코드) ---
let suggestDebounceTimer = null;
let suggestActiveIdx = -1;

function setupSearchAutocomplete() {
    const input = document.getElementById('corpInput');
    const suggestList = document.getElementById('searchSuggestList');
    if (!input || !suggestList) return;

    const closeSuggest = () => {
        suggestList.style.display = 'none';
        suggestList.innerHTML = '';
        suggestActiveIdx = -1;
    };

    input.addEventListener('input', () => {
        const q = input.value.trim();
        if (suggestDebounceTimer) clearTimeout(suggestDebounceTimer);
        if (!q) {
            closeSuggest();
            return;
        }
        suggestDebounceTimer = setTimeout(async () => {
            try {
                const res = await fetch(`/suggest?q=${encodeURIComponent(q)}&limit=10`);
                if (!res.ok) return;
                const data = await res.json();
                const items = data.items || [];
                if (items.length === 0) {
                    closeSuggest();
                    return;
                }
                suggestList.innerHTML = '';
                suggestActiveIdx = -1;
                items.forEach((item, idx) => {
                    const li = document.createElement('li');
                    li.dataset.displayName = item.display_name;
                    li.innerHTML = `<span class="suggest-name">${item.corp_name}</span><span class="suggest-code">${item.stock_code}</span>`;
                    li.addEventListener('mousedown', (e) => {
                        e.preventDefault();
                        input.value = item.display_name;
                        closeSuggest();
                        const startYear = document.getElementById('startYear').value;
                        const endYear = document.getElementById('endYear').value;
                        searchData(item.display_name, startYear, endYear, false);
                    });
                    suggestList.appendChild(li);
                });
                suggestList.style.display = 'block';
            } catch (err) {
                console.error('Autocomplete error:', err);
            }
        }, 150);
    });

    input.addEventListener('keydown', (e) => {
        const items = suggestList.querySelectorAll('li');
        if (suggestList.style.display === 'block' && items.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                suggestActiveIdx = (suggestActiveIdx + 1) % items.length;
                items.forEach((el, i) => el.classList.toggle('active', i === suggestActiveIdx));
                items[suggestActiveIdx].scrollIntoView({ block: 'nearest' });
                return;
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                suggestActiveIdx = (suggestActiveIdx - 1 + items.length) % items.length;
                items.forEach((el, i) => el.classList.toggle('active', i === suggestActiveIdx));
                items[suggestActiveIdx].scrollIntoView({ block: 'nearest' });
                return;
            } else if (e.key === 'Enter' && suggestActiveIdx >= 0) {
                e.preventDefault();
                const chosen = items[suggestActiveIdx].dataset.displayName;
                if (chosen) {
                    input.value = chosen;
                    closeSuggest();
                    const startYear = document.getElementById('startYear').value;
                    const endYear = document.getElementById('endYear').value;
                    searchData(chosen, startYear, endYear, false);
                    return;
                }
            } else if (e.key === 'Escape') {
                closeSuggest();
                return;
            }
        }
        if (e.key === 'Enter') {
            closeSuggest();
            document.getElementById('searchBtn').click();
        }
    });

    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !suggestList.contains(e.target)) {
            closeSuggest();
        }
    });
}

function formatKpiMoney(val) {
    if (val == null || isNaN(val) || val === 0) return '-';
    const abs = Math.abs(val);
    if (abs >= 1e12) return (val / 1e12).toFixed(2) + '조원';
    if (abs >= 1e8) return Math.round(val / 1e8).toLocaleString() + '억원';
    return Math.round(val).toLocaleString() + '원';
}

function updateKpiSummaryStrip(data) {
    const strip = document.getElementById('kpiSummaryStrip');
    if (!strip) return;
    if (!data || !data.ttm_data || data.ttm_data.length === 0) {
        strip.style.display = 'none';
        return;
    }
    const latest = data.ttm_data[data.ttm_data.length - 1];
    const price = latest['주가'];
    const mktCap = latest['시가총액'];
    const rev = latest['매출액'];
    const op = latest['영업이익'];
    const opMargin = latest['이익률'];
    const per = latest['PER'];
    const pbr = latest['PBR'];
    const roe = latest['ROE'];
    const roic = latest['ROIC'];

    // 최신 배당수익률 및 DPS (TTM 또는 가장 최근 연간 사업보고서 기준)
    let dps = latest['DPS'] || latest['수정DPS'];
    let divYield = latest['배당수익률'];
    if ((!dps || dps <= 0) && data.annual_data && data.annual_data.length > 0) {
        for (let i = data.annual_data.length - 1; i >= 0; i--) {
            const ad = data.annual_data[i];
            if ((ad['DPS'] && ad['DPS'] > 0) || (ad['수정DPS'] && ad['수정DPS'] > 0)) {
                dps = ad['DPS'] || ad['수정DPS'];
                divYield = price > 0 ? (dps / price) * 100 : null;
                break;
            }
        }
    }

    document.getElementById('kpiPrice').textContent = price ? `${Math.round(price).toLocaleString()}원` : '-';
    document.getElementById('kpiMktCap').textContent = formatKpiMoney(mktCap);
    document.getElementById('kpiRevenue').textContent = formatKpiMoney(rev);
    document.getElementById('kpiOpProfit').textContent = `${formatKpiMoney(op)} (${opMargin != null ? round2(opMargin) + '%' : '-'})`;
    document.getElementById('kpiPerPbr').textContent = `${per != null ? round2(per) + '배' : 'N/A'} / ${pbr != null ? round2(pbr) + '배' : '-'}`;
    document.getElementById('kpiRoeRoic').textContent = `${roe != null ? round2(roe) + '%' : '-'} / ${roic != null ? round2(roic) + '%' : '-'}`;
    document.getElementById('kpiDivYield').textContent = (divYield != null && dps > 0)
        ? `${round2(divYield)}% (${Math.round(dps).toLocaleString()}원)`
        : '무배당/미공시';

    strip.style.display = 'flex';
}

document.addEventListener("DOMContentLoaded", () => {
    // 14개 차트 초기화 (다크모드 테마 적용)
    const chartIdList = [
        'chart1', 'chart2', 'chart3', 'chart4', 'chart5',
        'chart6', 'chart7', 'chart8', 'chart9', 'chart10',
        'chart11', 'chart12', 'chart5_1', 'chart13'
    ];
    
    chartIdList.forEach((id, idx) => {
        let chartDom = document.getElementById(id);
        if (chartDom) {
            let chart = echarts.init(chartDom, 'dark');
            charts[idx] = chart;

            chart.on('click', function(params) {
                if (params.componentType === 'title') {
                    showChartModal(idx);
                }
            });
        }
    });
    
    // 토글 스위치 이벤트 리스너 추가
    const toggle = document.getElementById('dataModeToggle');
    if (toggle) {
        toggle.addEventListener('change', (e) => {
            currentMode = e.target.checked ? 'Annual' : 'TTM';
            document.getElementById('label-ttm').classList.toggle('active', !e.target.checked);
            document.getElementById('label-annual').classList.toggle('active', e.target.checked);
            
            if (globalChartData) {
                renderCharts(currentMode === 'TTM' ? globalChartData.ttm_data : globalChartData.annual_data);
                populateDySimYears();
            }
        });
    }

    // 윈도우 리사이즈 시 차트 리사이즈
    window.addEventListener('resize', () => {
        syncValDockHeight();
        charts.forEach(c => c && c.resize());
    });

    document.getElementById('searchBtn').addEventListener('click', () => {
        const corpName = document.getElementById('corpInput').value.trim();
        const startYear = document.getElementById('startYear').value;
        const endYear = document.getElementById('endYear').value;
        
        if (!corpName) return alert("기업명 또는 종목코드를 입력하세요.");
        // '조회 및 최신화' 버튼 클릭 시에는 최신 데이터 강제 동기화(refresh=true)
        searchData(corpName, startYear, endYear, true);
    });

    setupSearchAutocomplete();
    loadCompanyList();
});

async function loadCompanyList() {
    try {
        const res = await fetch('/list');
        const data = await res.json();
        const ul = document.getElementById('companyList');
        if (!ul) return;
        ul.innerHTML = '';
        (data.companies || []).forEach(company => {
            let li = document.createElement('li');
            li.textContent = company; // "기업명(종목코드)" 형식 표시
            li.onclick = () => {
                document.getElementById('corpInput').value = company;
                const startYear = document.getElementById('startYear').value;
                const endYear = document.getElementById('endYear').value;
                // 리스트에서 클릭 시 캐시된 엑셀 즉시 로드(refresh=false)
                searchData(company, startYear, endYear, false);
            };
            ul.appendChild(li);
        });
    } catch (e) {
        console.error("Failed to load list", e);
    }
}

async function searchData(corpName, startYear, endYear, forceRefresh = false) {
    const overlay = document.getElementById('loadingOverlay');
    const suggestList = document.getElementById('searchSuggestList');
    if (suggestList) suggestList.style.display = 'none';

    try {
        overlay.style.display = 'flex'; // 로딩 켜기
        
        const url = `/search?corp_name=${encodeURIComponent(corpName)}&start_year=${startYear}&end_year=${endYear}&refresh=${forceRefresh}`;
        const res = await fetch(url);
        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.detail || "데이터를 불러오지 못했습니다.");
        }
        
        const data = await res.json();
        globalChartData = data;
        currentDisplayCorpName = data.display_name || (data.stock_code ? `${data.corp_name}(${data.stock_code})` : data.corp_name);
        window.currentDisplayCorpName = currentDisplayCorpName;
        
        // 상단 헤더 및 검색창 모두 "기업명(종목코드)"로 통일 표시
        document.getElementById('currentCorpName').textContent = currentDisplayCorpName;
        document.getElementById('corpInput').value = currentDisplayCorpName;
        
        let badge = document.getElementById('latestReportBadge');
        if (badge && data.ttm_data && data.ttm_data.length > 0) {
            let lastData = data.ttm_data[data.ttm_data.length - 1];
            let qText = lastData.Quarter;
            if (qText === '2Q') qText = '반기';
            else if (qText === '4Q') qText = '사업보고서';
            badge.textContent = `최신: ${lastData.Year}년 ${qText}`;
            badge.style.display = 'inline-block';
        }

        // 종목 전환 시 밴드 기간 및 배당 시뮬레이션 상태 초기화
        currentBandMonths = { 9: 'all', 10: 'all', 11: 'all', 13: 'all' };
        currentValAlignActivePeriod = 'all';
        currentValAlignRange = null;
        updateKpiSummaryStrip(data);
        
        renderCharts(currentMode === 'TTM' ? data.ttm_data : data.annual_data);
        populateDySimYears();
        
        if (typeof renderDcfTab === 'function') {
            renderDcfTab(data);
        }
        
        loadCompanyList();
        
    } catch (e) {
        alert("오류: " + e.message);
    } finally {
        overlay.style.display = 'none'; // 로딩 끄기
    }
}

function renderCharts(viewData) {
    if (!viewData || viewData.length === 0) return;

    let xAxisData = viewData.map(d => d.Year + (currentMode === 'TTM' ? '.' + d.Quarter : ''));
    
    const yAxisFormatter = (value) => {
        if (value == null || isNaN(value)) return '-';
        if (Math.abs(value) >= 1000000000000) {
            return (value / 1000000000000).toFixed(1) + '조';
        } else if (Math.abs(value) >= 100000000) {
            return (value / 100000000).toFixed(0) + '억';
        } else if (Math.abs(value) >= 10000) {
            return (value / 10000).toFixed(0) + '만';
        }
        return value.toLocaleString();
    };

    const pctFormatter = (val) => (val != null && !isNaN(val)) ? `${round2(val)}%` : '-';
    const mulFormatter = (val) => (val != null && !isNaN(val)) ? `${round2(val)}배` : '-';

    // [요청사항 3 완벽 해결]
    // 기존 axisPointer: { type: 'cross' }는 다중 Y축(특히 PER/PBR/배당 밴드의 숨김 제3축 yAxisIndex: 2 환산주가 축)의
    // 마우스 커서 Y좌표값을 우측 Y축 위에 '푸른색 바탕의 흰색 숫자' 라벨로 강제 표시하여 실제 주가 축이나 툴팁 숫자와 전혀 맞지 않는 현상을 유발했음.
    // axisPointer를 세로 기준선(type: 'line')으로 설정하고 불필요한 축 좌표 플로팅 배지(label.show: false)를 제거하여 가독성과 수치 정합성을 확보함.
    const commonOptions = {
        backgroundColor: 'transparent',
        tooltip: { 
            trigger: 'axis', 
            axisPointer: {
                type: 'line',
                lineStyle: { color: '#94a3b8', width: 1, type: 'dashed' },
                label: { show: false }
            },
            valueFormatter: (value) => {
                if (value == null || isNaN(value)) return '-';
                if (Math.abs(value) >= 1000000000000) return (value / 1000000000000).toFixed(2) + '조원';
                if (Math.abs(value) >= 100000000) return Math.round(value / 100000000).toLocaleString() + '억원';
                if (Math.abs(value) >= 10000) return Math.round(value / 10000).toLocaleString() + '만원';
                return Number(value).toLocaleString();
            }
        },
        legend: { top: '6%' },
        grid: { left: '3%', right: '4%', bottom: '15%', containLabel: true },
        dataZoom: [
            { type: 'inside', start: 0, end: 100 },
            { type: 'slider', start: 0, end: 100, bottom: '2%' }
        ]
    };

    const applyOption = (chartIndex, title, optionOverrides) => {
        if (!charts[chartIndex]) return;
        
        if (optionOverrides.series) {
            optionOverrides.series = optionOverrides.series.map(s => {
                if (s.type === 'line') {
                    return { smooth: true, ...s };
                }
                return s;
            });
        }

        charts[chartIndex].setOption({
            title: { text: withCorpTag(title), left: 'center', top: 0, triggerEvent: true },
            ...commonOptions,
            ...optionOverrides
        }, true);
    };

    // 1. 실적 차트 (매출액, 영업이익, 당기순이익)
    applyOption(0, '1. 실적 추이', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: [
            { type: 'value', name: '매출액', axisLabel: { formatter: yAxisFormatter }, scale: true },
            { type: 'value', name: '이익', axisLabel: { formatter: yAxisFormatter }, scale: true, splitLine: { show: false } }
        ],
        series: [
            { name: '매출액', type: 'bar', data: viewData.map(d => d['매출액']) },
            { name: '영업이익', type: 'line', yAxisIndex: 1, data: viewData.map(d => d['영업이익']) },
            { name: '당기순이익', type: 'line', yAxisIndex: 1, data: viewData.map(d => d['당기순이익']) }
        ]
    });

    // 2. 매출액 & 이익률
    applyOption(1, '2. 매출액 & 이익률', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: [
            { type: 'value', name: '매출액(원)', axisLabel: { formatter: yAxisFormatter }, scale: true },
            { type: 'value', name: '이익률(%)', axisLabel: { formatter: '{value}%' }, scale: true, splitLine: { show: false } }
        ],
        series: [
            { name: '매출액', type: 'bar', data: viewData.map(d => d['매출액']) },
            { name: '매출총이익률', type: 'line', yAxisIndex: 1, data: viewData.map(d => round2(d['매출총이익률'])), tooltip: { valueFormatter: pctFormatter } },
            { name: '영업이익률', type: 'line', yAxisIndex: 1, data: viewData.map(d => round2(d['이익률'])), tooltip: { valueFormatter: pctFormatter } }
        ]
    });

    // 3. 매출총이익률 & 판관비율
    applyOption(2, '3. 이익 구조 (매출총이익률 & 판관비율)', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: { type: 'value', name: '비율(%)', axisLabel: { formatter: '{value}%' }, scale: true },
        series: [
            { name: '매출총이익률', type: 'line', data: viewData.map(d => round2(d['매출총이익률'])), tooltip: { valueFormatter: pctFormatter } },
            { name: '판관비율', type: 'line', data: viewData.map(d => round2(d['판관비율'])), tooltip: { valueFormatter: pctFormatter } }
        ]
    });

    // 4. 이익 & 현금흐름
    applyOption(3, '4. 이익 및 현금흐름 퀄리티', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: { type: 'value', axisLabel: { formatter: yAxisFormatter }, scale: true },
        series: [
            { name: '영업이익', type: 'bar', data: viewData.map(d => d['영업이익']) },
            { name: '영업활동현금흐름', type: 'line', data: viewData.map(d => d['영업활동현금흐름']) }
        ]
    });

    // 5. 이자보상배율
    applyOption(4, '5. 이자보상배율 (안전성)', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: { type: 'value', name: '배율(배)', scale: true },
        series: [
            { name: '이자보상배율', type: 'line', data: viewData.map(d => round2(d['이자보상배율'])), areaStyle: {}, tooltip: { valueFormatter: mulFormatter } }
        ]
    });

    // 5-1. 연간 배당금 및 배당성향 (안전성)
    let annualList = (globalChartData && globalChartData.annual_data && globalChartData.annual_data.length > 0)
        ? globalChartData.annual_data
        : viewData.filter(d => !d.Quarter || d.Quarter === '4Q');
    
    let divXAxis = annualList.map(d => (d.Year ? d.Year + '년' : '-'));
    applyOption(12, '5-1. 연간 배당총액 및 배당성향 (안전성)', {
        xAxis: { type: 'category', data: divXAxis },
        yAxis: [
            { type: 'value', name: '연간 배당총액(원)', axisLabel: { formatter: yAxisFormatter }, scale: true },
            { type: 'value', name: '배당성향(%)', axisLabel: { formatter: '{value}%' }, scale: true, splitLine: { show: false } }
        ],
        series: [
            {
                name: '연간 배당총액',
                type: 'bar',
                data: annualList.map(d => d['배당금'] || 0),
                itemStyle: { color: '#5470c6' },
                tooltip: { valueFormatter: (val) => val != null ? yAxisFormatter(val) + ` (${Number(val).toLocaleString()}원)` : '-' }
            },
            {
                name: '배당성향',
                type: 'line',
                yAxisIndex: 1,
                data: annualList.map(d => (d['당기순이익'] > 0 && d['배당금'] > 0) ? round2((d['배당금'] / d['당기순이익']) * 100) : (d['배당성향'] != null ? round2(d['배당성향']) : null)),
                lineStyle: { color: '#fac858', width: 3 },
                itemStyle: { color: '#fac858' },
                tooltip: { valueFormatter: pctFormatter }
            }
        ]
    });

    // 6. 순 단기금융자산 & 당기순이익
    applyOption(5, '6. 잉여 자금 및 실적', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: { type: 'value', axisLabel: { formatter: yAxisFormatter }, scale: true },
        series: [
            { name: '순단기금융자산', type: 'bar', data: viewData.map(d => d['순단기금융자산']) },
            { name: '당기순이익', type: 'line', data: viewData.map(d => d['당기순이익']) }
        ]
    });

    // 7. 현금흐름 추이 및 기업 상태
    applyOption(6, '7. 현금흐름 3대 지표', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: { type: 'value', axisLabel: { formatter: yAxisFormatter }, scale: true },
        series: [
            { name: '영업활동CF', type: 'line', data: viewData.map(d => d['영업활동현금흐름']) },
            { name: '투자활동CF', type: 'line', data: viewData.map(d => d['투자활동현금흐름']) },
            { name: '재무활동CF', type: 'line', data: viewData.map(d => d['재무활동현금흐름']) }
        ]
    });

    // 8. ROE & PBR & ROIC
    applyOption(7, '8. 자본 효율성 (ROE, ROIC, PBR)', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: [
            { type: 'value', name: '수익성(%)', axisLabel: { formatter: '{value}%' }, scale: true },
            { type: 'value', name: 'PBR(배)', splitLine: { show: false }, scale: true }
        ],
        series: [
            { name: 'ROE', type: 'line', data: viewData.map(d => round2(d['ROE'])), tooltip: { valueFormatter: pctFormatter } },
            { name: 'ROIC', type: 'line', data: viewData.map(d => round2(d['ROIC'])), tooltip: { valueFormatter: pctFormatter } },
            { name: 'PBR', type: 'line', yAxisIndex: 1, data: viewData.map(d => round2(d['PBR'])), tooltip: { valueFormatter: mulFormatter } }
        ]
    });

    // 9. 영업활동현금흐름 대비 재투자(CAPEX)
    applyOption(8, '9. 영업활동현금흐름 대비 재투자(CAPEX/OCF)', {
        xAxis: { type: 'category', data: xAxisData },
        yAxis: [
            { type: 'value', name: '금액(원)', axisLabel: { formatter: yAxisFormatter }, scale: true },
            { type: 'value', name: '비율(%)', axisLabel: { formatter: '{value}%' }, scale: true, splitLine: { show: false } }
        ],
        series: [
            { name: 'CAPEX', type: 'bar', data: viewData.map(d => d['CAPEX']) },
            { name: 'CAPEX/OCF 비율', type: 'line', yAxisIndex: 1, data: viewData.map(d => round2(d['CAPEX_OCF_비율'])), tooltip: { valueFormatter: pctFormatter } }
        ]
    });

    // 10~12. 밸류에이션 밴드 차트 (PER / PBR / 배당수익률)
    if (globalChartData && globalChartData.band_data && globalChartData.band_data.length > 0) {
        let useAnnualBand = (currentMode === 'Annual' && globalChartData.annual_band_data && globalChartData.annual_band_data.length > 0);
        let bandData = useAnnualBand ? globalChartData.annual_band_data : globalChartData.band_data;
        window.currentBandData = bandData;
        // 밸류에이션 방향성 진단용 원본 주봉(TTM) 데이터 보존 (배당 시뮬레이션·연간 토글 오염 차단)
        window.cleanWeeklyBandData = JSON.parse(JSON.stringify(globalChartData.band_data));

        // 13번 차트용 히스토리 데이터는 항상 주봉주가 + TTM(연환산) 실적 시계열(2016~최신)을 유지
        let historyData = enrichHistoryDataWithTTM(globalChartData.band_data, globalChartData.ttm_data);
        window.currentHistoryData = historyData;

        // 툴바 표시 및 타이틀에 기업명(종목코드) 반영
        let perToolbar = document.getElementById('perBandToolbar');
        let pbrToolbar = document.getElementById('pbrBandToolbar');
        let dyToolbar = document.getElementById('dyBandToolbar');
        let epToolbar = document.getElementById('epHistoryToolbar');
        if (perToolbar) {
            perToolbar.style.display = 'flex';
            const t = perToolbar.querySelector('.band-toolbar-title');
            if (t) t.textContent = withCorpTag('10. 주가수익비율 (PER) 밴드');
        }
        if (pbrToolbar) {
            pbrToolbar.style.display = 'flex';
            const t = pbrToolbar.querySelector('.band-toolbar-title');
            if (t) t.textContent = withCorpTag('11. 주가순자산비율 (PBR) 밴드');
        }
        if (dyToolbar) {
            dyToolbar.style.display = 'flex';
            const t = dyToolbar.querySelector('.band-toolbar-title');
            if (t) t.textContent = withCorpTag('12. 주가배당수익률 (Dividend Yield) 밴드');
        }
        if (epToolbar) {
            epToolbar.style.display = 'flex';
            const t = epToolbar.querySelector('.band-toolbar-title');
            if (t) t.textContent = withCorpTag('13. 실적&주가 히스토리 (TTM)');
        }
        
        let bandXAxis = bandData.map(d => d.date || d.Year);
        let latestPriceVal = (bandData.length > 0 && bandData[bandData.length - 1]['price'])
            ? bandData[bandData.length - 1]['price']
            : (viewData.length > 0 && viewData[viewData.length - 1]['주가'] ? viewData[viewData.length - 1]['주가'] : null);
        let currentPrice = latestPriceVal ? Math.round(latestPriceVal).toLocaleString() : '-';
        let bandLabel = useAnnualBand ? '(연간/연말종가)' : '(TTM/주말종가)';
        
        const priceFormatter = (value) => {
            if (value == null || isNaN(value)) return '-';
            return Math.round(Number(value)).toLocaleString() + '원';
        };
        
        // 밸류에이션 밴드 2단 범례 (윗줄: 차트 표시 선 / 아랫줄: 환산주가·보조지표 점 — 선/점 겹침 제거 및 위아래 구분)
        const LEGEND_ICON_DASHED = 'path://M0,4 L6,4 L6,6.5 L0,6.5 Z M9,4 L15,4 L15,6.5 L9,6.5 Z M18,4 L24,4 L24,6.5 L18,6.5 Z';
        const LEGEND_ICON_SOLID  = 'path://M0,4 L24,4 L24,6.8 L0,6.8 Z';
        const LEGEND_ICON_THICK  = 'path://M0,3 L24,3 L24,7.5 L0,7.5 Z';

        const buildBandLegends = (metricName, dotLegendNames) => [
            {
                top: 30,
                left: 'center',
                itemWidth: 22,
                itemHeight: 10,
                itemGap: 14,
                textStyle: { color: '#e2e8f0', fontSize: 12 },
                data: [
                    { name: '역사적 최고점', icon: LEGEND_ICON_DASHED },
                    { name: '상위 10%', icon: LEGEND_ICON_DASHED },
                    { name: '10년 중앙값', icon: LEGEND_ICON_THICK },
                    { name: '하위 10%', icon: LEGEND_ICON_DASHED },
                    { name: '역사적 최저점', icon: LEGEND_ICON_DASHED },
                    { name: metricName, icon: LEGEND_ICON_SOLID },
                    { name: '주가', icon: LEGEND_ICON_SOLID }
                ]
            },
            {
                top: 56,
                left: 'center',
                itemWidth: 10,
                itemHeight: 10,
                itemGap: 14,
                backgroundColor: 'rgba(15, 23, 42, 0.45)',
                borderColor: '#334155',
                borderWidth: 1,
                borderRadius: 6,
                padding: [4, 12],
                textStyle: { color: '#cbd5e1', fontSize: 11.5 },
                data: dotLegendNames.map(name => ({ name, icon: 'circle' }))
            }
        ];

        const bandGridOption = { left: '3%', right: '4%', top: 108, bottom: '15%', containLabel: true };

        const initPerStats = calcBandStats(bandData, 'PER');
        const initPbrStats = calcBandStats(bandData, 'PBR');
        const initDyStats  = calcBandStats(bandData, '배당수익률');

        // 10. PER 차트 (우측 주가축 왜곡 방지를 위해 환산주가는 숨김 3축에 격리 + axisPointer 비활성화)
        let pMax = initPerStats ? initPerStats.max : 0;
        let p90 = initPerStats ? initPerStats.p90 : 0;
        let perYAxisOpt = { type: 'value', name: 'PER(배)', scale: true };
        if (p90 > 0 && (pMax / p90 > 3.0) && pMax > 150) {
            perYAxisOpt.max = Math.max(150, Math.ceil(p90 * 1.5));
        }

        applyOption(9, `10. 주가수익비율 (PER) 밴드 ${bandLabel} (현재 주가: ${currentPrice}원)`, {
            legend: buildBandLegends('PER', [
                '역사적 최고점 환산주가',
                '상위 10% 환산주가',
                '하위 10% 환산주가',
                '역사적 최저점 환산주가'
            ]),
            grid: bandGridOption,
            xAxis: { type: 'category', data: bandXAxis },
            yAxis: [
                perYAxisOpt,
                { type: 'value', name: '주가(원)', scale: true, splitLine: { show: false }, axisLabel: { formatter: (v) => v != null ? Number(v).toLocaleString() + '원' : '' } },
                { type: 'value', show: false, axisPointer: { show: false } }
            ],
            series: [
                { name: '역사적 최고점', type: 'line', data: bandData.map(() => initPerStats ? round2(initPerStats.max) : null), lineStyle: { type: 'dashed', color: '#ff4d4f' }, itemStyle: { color: '#ff4d4f' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '상위 10%', type: 'line', data: bandData.map(() => initPerStats ? round2(initPerStats.p90) : null), lineStyle: { type: 'dashed', color: '#ffa39e' }, itemStyle: { color: '#ffa39e' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '10년 중앙값', type: 'line', data: bandData.map(() => initPerStats ? round2(initPerStats.median) : null), lineStyle: { color: '#e6a23c', width: 4 }, itemStyle: { color: '#e6a23c' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '하위 10%', type: 'line', data: bandData.map(() => initPerStats ? round2(initPerStats.p10) : null), lineStyle: { type: 'dashed', color: '#91caff' }, itemStyle: { color: '#91caff' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '역사적 최저점', type: 'line', data: bandData.map(() => initPerStats ? round2(initPerStats.min) : null), lineStyle: { type: 'dashed', color: '#1890ff' }, itemStyle: { color: '#1890ff' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: 'PER', type: 'line', data: bandData.map(d => round2(d['PER'])), lineStyle: { color: '#ffffff', width: 2 }, itemStyle: { color: '#ffffff' }, areaStyle: { opacity: 0.1 }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { 
                    name: '주가', 
                    type: 'line', 
                    yAxisIndex: 1, 
                    data: bandData.map(d => d['price']), 
                    lineStyle: { color: '#00ff00', width: 2 },
                    itemStyle: { color: '#00ff00' },
                    symbol: 'none',
                    tooltip: { valueFormatter: priceFormatter }
                },
                { 
                    name: '역사적 최고점 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PER', d, initPerStats ? initPerStats.max : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#ff4d4f' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '상위 10% 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PER', d, initPerStats ? initPerStats.p90 : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#ffa39e' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '하위 10% 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PER', d, initPerStats ? initPerStats.p10 : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#91caff' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '역사적 최저점 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PER', d, initPerStats ? initPerStats.min : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#1890ff' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                }
            ]
        });

        // 11. PBR 차트 (4종 환산주가 및 ROE를 숨김 3축 yAxisIndex: 2로 격리하여 우측 주가축 왜곡 방지)
        applyOption(10, `11. 주가순자산비율 (PBR) 밴드 ${bandLabel} (현재 주가: ${currentPrice}원)`, {
            legend: buildBandLegends('PBR', [
                '역사적 최고점 환산주가',
                '상위 10% 환산주가',
                '하위 10% 환산주가',
                '역사적 최저점 환산주가',
                '현재 ROE',
                '10년 평균 ROE'
            ]),
            grid: bandGridOption,
            xAxis: { type: 'category', data: bandXAxis },
            yAxis: [
                { type: 'value', name: 'PBR(배)', scale: true },
                { type: 'value', name: '주가(원)', scale: true, splitLine: { show: false }, axisLabel: { formatter: (v) => v != null ? Number(v).toLocaleString() + '원' : '' } },
                { type: 'value', show: false, axisPointer: { show: false } }
            ],
            series: [
                { name: '역사적 최고점', type: 'line', data: bandData.map(() => initPbrStats ? round2(initPbrStats.max) : null), lineStyle: { type: 'dashed', color: '#ff4d4f' }, itemStyle: { color: '#ff4d4f' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '상위 10%', type: 'line', data: bandData.map(() => initPbrStats ? round2(initPbrStats.p90) : null), lineStyle: { type: 'dashed', color: '#ffa39e' }, itemStyle: { color: '#ffa39e' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '10년 중앙값', type: 'line', data: bandData.map(() => initPbrStats ? round2(initPbrStats.median) : null), lineStyle: { color: '#e6a23c', width: 4 }, itemStyle: { color: '#e6a23c' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '하위 10%', type: 'line', data: bandData.map(() => initPbrStats ? round2(initPbrStats.p10) : null), lineStyle: { type: 'dashed', color: '#91caff' }, itemStyle: { color: '#91caff' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: '역사적 최저점', type: 'line', data: bandData.map(() => initPbrStats ? round2(initPbrStats.min) : null), lineStyle: { type: 'dashed', color: '#1890ff' }, itemStyle: { color: '#1890ff' }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { name: 'PBR', type: 'line', data: bandData.map(d => round2(d['PBR'])), lineStyle: { color: '#ffffff', width: 2 }, itemStyle: { color: '#ffffff' }, areaStyle: { opacity: 0.1 }, symbol: 'none', tooltip: { valueFormatter: mulFormatter } },
                { 
                    name: '주가', 
                    type: 'line', 
                    yAxisIndex: 1, 
                    data: bandData.map(d => d['price']), 
                    lineStyle: { color: '#00ff00', width: 2 },
                    itemStyle: { color: '#00ff00' },
                    symbol: 'none',
                    tooltip: { valueFormatter: priceFormatter }
                },
                { 
                    name: '역사적 최고점 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PBR', d, initPbrStats ? initPbrStats.max : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#ff4d4f' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '상위 10% 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PBR', d, initPbrStats ? initPbrStats.p90 : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#ffa39e' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '하위 10% 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PBR', d, initPbrStats ? initPbrStats.p10 : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#91caff' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '역사적 최저점 환산주가', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('PBR', d, initPbrStats ? initPbrStats.min : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#1890ff' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '현재 ROE', 
                    type: 'line', 
                    yAxisIndex: 2,
                    data: bandData.map(d => round2(d['Current_ROE'])), 
                    symbol: 'none',
                    showSymbol: false, 
                    lineStyle: { opacity: 0 },
                    itemStyle: { color: '#c084fc' },
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: pctFormatter }
                },
                { 
                    name: '10년 평균 ROE', 
                    type: 'line', 
                    yAxisIndex: 2,
                    data: bandData.map(d => round2(d['Median_ROE'])), 
                    symbol: 'none',
                    showSymbol: false, 
                    lineStyle: { opacity: 0 },
                    itemStyle: { color: '#34d399' },
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: pctFormatter }
                }
            ]
        });

        // 12. 배당수익률 차트 (밴드 데이터 연동, 4종 환산주가는 숨김 3축 yAxisIndex: 2 격리)
        applyOption(11, `12. 주가배당수익률 (Dividend Yield) 밴드 ${bandLabel} (현재 주가: ${currentPrice}원)`, {
            legend: buildBandLegends('배당수익률', [
                '역사적 최고점 환산주가 (안전마진)',
                '상위 10% 환산주가 (안전마진)',
                '하위 10% 환산주가 (저배당)',
                '역사적 최저점 환산주가 (저배당)'
            ]),
            grid: bandGridOption,
            xAxis: { type: 'category', data: bandXAxis },
            yAxis: [
                { type: 'value', name: '배당수익률(%)', axisLabel: { formatter: '{value}%' }, scale: true },
                { type: 'value', name: '주가(원)', scale: true, splitLine: { show: false }, axisLabel: { formatter: (v) => v != null ? Number(v).toLocaleString() + '원' : '' } },
                { type: 'value', show: false, axisPointer: { show: false } }
            ],
            series: [
                { name: '역사적 최고점', type: 'line', data: bandData.map(() => initDyStats ? round2(initDyStats.max) : null), lineStyle: { type: 'dashed', color: '#ff4d4f' }, itemStyle: { color: '#ff4d4f' }, symbol: 'none', tooltip: { valueFormatter: pctFormatter } },
                { name: '상위 10%', type: 'line', data: bandData.map(() => initDyStats ? round2(initDyStats.p90) : null), lineStyle: { type: 'dashed', color: '#ffa39e' }, itemStyle: { color: '#ffa39e' }, symbol: 'none', tooltip: { valueFormatter: pctFormatter } },
                { name: '10년 중앙값', type: 'line', data: bandData.map(() => initDyStats ? round2(initDyStats.median) : null), lineStyle: { color: '#e6a23c', width: 4 }, itemStyle: { color: '#e6a23c' }, symbol: 'none', tooltip: { valueFormatter: pctFormatter } },
                { name: '하위 10%', type: 'line', data: bandData.map(() => initDyStats ? round2(initDyStats.p10) : null), lineStyle: { type: 'dashed', color: '#91caff' }, itemStyle: { color: '#91caff' }, symbol: 'none', tooltip: { valueFormatter: pctFormatter } },
                { name: '역사적 최저점', type: 'line', data: bandData.map(() => initDyStats ? round2(initDyStats.min) : null), lineStyle: { type: 'dashed', color: '#1890ff' }, itemStyle: { color: '#1890ff' }, symbol: 'none', tooltip: { valueFormatter: pctFormatter } },
                { name: '배당수익률', type: 'line', data: bandData.map(d => round2(d['배당수익률'])), lineStyle: { color: '#ffffff', width: 2 }, itemStyle: { color: '#ffffff' }, areaStyle: { opacity: 0.1 }, symbol: 'none', tooltip: { valueFormatter: pctFormatter } },
                { 
                    name: '주가', 
                    type: 'line', 
                    yAxisIndex: 1, 
                    data: bandData.map(d => d['price']), 
                    lineStyle: { color: '#00ff00', width: 2 },
                    itemStyle: { color: '#00ff00' },
                    symbol: 'none',
                    tooltip: { valueFormatter: priceFormatter }
                },
                { 
                    name: '역사적 최고점 환산주가 (안전마진)', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('배당수익률', d, initDyStats ? initDyStats.max : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#ff4d4f' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '상위 10% 환산주가 (안전마진)', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('배당수익률', d, initDyStats ? initDyStats.p90 : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#ffa39e' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '하위 10% 환산주가 (저배당)', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('배당수익률', d, initDyStats ? initDyStats.p10 : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#91caff' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                },
                { 
                    name: '역사적 최저점 환산주가 (저배당)', 
                    type: 'line', 
                    yAxisIndex: 2, 
                    data: bandData.map(d => calcConvertedPrice('배당수익률', d, initDyStats ? initDyStats.min : null)), 
                    lineStyle: { opacity: 0 }, 
                    itemStyle: { color: '#1890ff' }, 
                    symbol: 'none',
                    showSymbol: false,
                    emphasis: { disabled: true },
                    tooltip: { valueFormatter: priceFormatter } 
                }
            ]
        });

        // 13. 실적(TTM) & 주봉주가 히스토리 상관관계 분석 차트
        const formatExactMoney = (val) => {
            if (val == null || isNaN(val)) return '-';
            const abs = Math.abs(val);
            if (abs >= 1e12) return (val / 1e12).toFixed(2) + '조원';
            if (abs >= 1e8) return Math.round(val / 1e8).toLocaleString() + '억원';
            if (abs >= 1e4) return Math.round(val / 1e4).toLocaleString() + '만원';
            return Math.round(val).toLocaleString() + '원';
        };

        const computeEpCorrelations = (slicedList) => {
            const pricesArr = slicedList.map(d => d['price']);
            const rRev = calcPearsonCorrelation(slicedList.map(d => d['매출액']), pricesArr);
            const rOp = calcPearsonCorrelation(slicedList.map(d => d['영업이익']), pricesArr);
            const rNi = calcPearsonCorrelation(slicedList.map(d => d['당기순이익']), pricesArr);

            const candidates = [
                { key: '매출액', label: '매출액', r: rRev, color: '#38bdf8' },
                { key: '영업이익', label: '영업이익', r: rOp, color: '#f59e0b' },
                { key: '당기순이익', label: '당기순이익', r: rNi, color: '#c084fc' }
            ].filter(c => c.r != null && !isNaN(c.r));

            let best = null;
            if (candidates.length > 0) {
                candidates.sort((a, b) => b.r - a.r);
                best = candidates[0];
            }
            return { rRev, rOp, rNi, best };
        };

        const renderEpCorrBadgesDOM = (corrObj) => {
            const badgeBox = document.getElementById('epCorrBadges');
            if (!badgeBox) return;
            const { rRev, rOp, rNi, best } = corrObj;
            const isBest = (k) => best && best.key === k;

            badgeBox.innerHTML = `
                <span class="corr-badge ${isBest('매출액') ? 'dominant' : ''}" title="조회구간 내 TTM 매출액과 주봉주가의 피어슨 상관계수(r)">
                    <span class="corr-dot" style="background:#38bdf8;"></span>매출↔주가 r=${formatCorrValue(rRev)}
                </span>
                <span class="corr-badge ${isBest('영업이익') ? 'dominant' : ''}" title="조회구간 내 TTM 영업이익과 주봉주가의 피어슨 상관계수(r)">
                    <span class="corr-dot" style="background:#f59e0b;"></span>영업이익↔주가 r=${formatCorrValue(rOp)}
                </span>
                <span class="corr-badge ${isBest('당기순이익') ? 'dominant' : ''}" title="조회구간 내 TTM 당기순이익과 주봉주가의 피어슨 상관계수(r)">
                    <span class="corr-dot" style="background:#c084fc;"></span>순이익↔주가 r=${formatCorrValue(rNi)}
                </span>
                ${best ? `<span class="corr-badge corr-summary-tag">핵심동조: ${best.label} (${describeCorrStrength(best.r)})</span>` : ''}
            `;
        };

        const buildNormalizedSeries = (fullList, key, sIdx, eIdx) => {
            let sub = fullList.slice(sIdx, eIdx + 1).map(d => d[key]).filter(v => v != null && typeof v === 'number' && isFinite(v));
            if (sub.length === 0) return fullList.map(() => null);
            let minV = Math.min(...sub);
            let maxV = Math.max(...sub);
            if (maxV === minV) return fullList.map(d => (d[key] != null && isFinite(d[key])) ? 50 : null);
            return fullList.map(d => {
                let v = d[key];
                if (v == null || typeof v !== 'number' || !isFinite(v)) return null;
                return round2(((v - minV) / (maxV - minV)) * 100);
            });
        };

        window.currentEpCorr = computeEpCorrelations(historyData);
        renderEpCorrBadgesDOM(window.currentEpCorr);

        window.renderEpHistoryChart = (zoomStart = 0, zoomEnd = 100) => {
            let hData = window.currentHistoryData || [];
            if (hData.length === 0 || !charts[13]) return;

            let sIdx = Math.max(0, Math.floor(hData.length * zoomStart / 100));
            let eIdx = Math.min(hData.length - 1, Math.ceil(hData.length * zoomEnd / 100) - 1);
            if (eIdx < sIdx) eIdx = hData.length - 1;

            let sliced = hData.slice(sIdx, eIdx + 1);
            let corr = computeEpCorrelations(sliced);
            window.currentEpCorr = corr;
            renderEpCorrBadgesDOM(corr);

            let hXAxis = hData.map(d => d.date || `${d.Year}.${d.Quarter}`);
            let latestP = hData[hData.length - 1]['price'];
            let latestPFormatted = latestP ? Math.round(latestP).toLocaleString() : '-';

            let modeLabel = currentEpScaleMode === 'multi'
                ? '다중축 흐름비교'
                : (currentEpScaleMode === 'single' ? '실적통합축 절대규모' : '0~100% 정규화 상관비교');
            let corrTitleText = corr.best
                ? `주도지표: ${corr.best.label}(r=${formatCorrValue(corr.best.r)})`
                : `상관계수 산출`;

            let yAxisConfig;
            let revData, opData, niData, priceData;
            let revAxisIdx, opAxisIdx, niAxisIdx, priceAxisIdx;

            if (currentEpScaleMode === 'norm') {
                yAxisConfig = [
                    { type: 'value', name: '구간 내 상대위치(%)', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
                    { type: 'value', show: false, axisPointer: { show: false } },
                    { type: 'value', show: false, axisPointer: { show: false } }
                ];
                revData = buildNormalizedSeries(hData, '매출액', sIdx, eIdx);
                opData = buildNormalizedSeries(hData, '영업이익', sIdx, eIdx);
                niData = buildNormalizedSeries(hData, '당기순이익', sIdx, eIdx);
                priceData = buildNormalizedSeries(hData, 'price', sIdx, eIdx);
                revAxisIdx = 0; opAxisIdx = 0; niAxisIdx = 0; priceAxisIdx = 0;
            } else if (currentEpScaleMode === 'single') {
                yAxisConfig = [
                    { type: 'value', name: '실적(TTM, 원)', axisLabel: { formatter: yAxisFormatter }, scale: true },
                    { type: 'value', name: '주봉주가(원)', scale: true, splitLine: { show: false }, axisLabel: { formatter: (v) => v != null ? Number(v).toLocaleString() + '원' : '' } },
                    { type: 'value', show: false, scale: true, axisPointer: { show: false } }
                ];
                revData = hData.map(d => d['매출액']);
                opData = hData.map(d => d['영업이익']);
                niData = hData.map(d => d['당기순이익']);
                priceData = hData.map(d => d['price']);
                revAxisIdx = 0; opAxisIdx = 0; niAxisIdx = 0; priceAxisIdx = 1;
            } else {
                // 'multi' (기본: 영업이익/당기순이익 좌측축, 주봉주가 우측축, 매출액은 독립 스케일 배경 영역으로 이익 라인 압축 방지)
                yAxisConfig = [
                    { type: 'value', name: '이익(영업·순이익)', axisLabel: { formatter: yAxisFormatter }, scale: true },
                    { type: 'value', name: '주봉주가(원)', scale: true, splitLine: { show: false }, axisLabel: { formatter: (v) => v != null ? Number(v).toLocaleString() + '원' : '' } },
                    { type: 'value', name: '매출액(TTM)', show: false, scale: true, axisPointer: { show: false } }
                ];
                revData = hData.map(d => d['매출액']);
                opData = hData.map(d => d['영업이익']);
                niData = hData.map(d => d['당기순이익']);
                priceData = hData.map(d => d['price']);
                revAxisIdx = 2; opAxisIdx = 0; niAxisIdx = 0; priceAxisIdx = 1;
            }

            applyOption(13, `13. 실적(TTM) & 주봉주가 히스토리 [${modeLabel} | ${corrTitleText}] (현재 주가: ${latestPFormatted}원)`, {
                xAxis: { type: 'category', data: hXAxis },
                yAxis: yAxisConfig,
                dataZoom: [
                    { type: 'inside', start: zoomStart, end: zoomEnd },
                    { type: 'slider', start: zoomStart, end: zoomEnd, bottom: '2%' }
                ],
                tooltip: {
                    trigger: 'axis',
                    axisPointer: {
                        type: 'line',
                        lineStyle: { color: '#94a3b8', width: 1, type: 'dashed' },
                        label: { show: false }
                    },
                    formatter: function(params) {
                        if (!params || params.length === 0) return '';
                        let idx = params[0].dataIndex;
                        let item = (window.currentHistoryData && window.currentHistoryData[idx]) ? window.currentHistoryData[idx] : null;
                        if (!item) return '';

                        let qTag = (item.Year && item.Quarter) ? `${item.Year}.${item.Quarter} TTM` : 'TTM';
                        let html = `<div style="font-weight:700; margin-bottom:6px; border-bottom:1px solid #475569; padding-bottom:4px;">📅 ${item.date || params[0].axisValue} <span style="color:#38bdf8; font-size:0.82rem;">(반영실적: ${qTag})</span></div>`;

                        params.forEach(p => {
                            let sName = p.seriesName;
                            let dot = p.marker;
                            let lineStr = '';
                            let normSuffix = (currentEpScaleMode === 'norm' && p.value != null && !isNaN(p.value))
                                ? ` <span style="color:#94a3b8; font-size:0.8rem;">[구간위치: ${p.value}%]</span>`
                                : '';

                            if (sName === '매출액 (TTM)') {
                                lineStr = `<b>${formatExactMoney(item['매출액'])}</b>${normSuffix}`;
                            } else if (sName === '영업이익 (TTM)') {
                                let opm = (item['이익률'] != null && !isNaN(item['이익률']))
                                    ? ` (이익률 ${round2(item['이익률'])}%)`
                                    : (item['매출액'] > 0 && item['영업이익'] != null ? ` (이익률 ${round2((item['영업이익'] / item['매출액']) * 100)}%)` : '');
                                lineStr = `<b>${formatExactMoney(item['영업이익'])}</b><span style="color:#cbd5e1; font-size:0.82rem;">${opm}</span>${normSuffix}`;
                            } else if (sName === '당기순이익 (TTM)') {
                                let nim = (item['당기순이익률'] != null && !isNaN(item['당기순이익률']))
                                    ? ` (순이익률 ${round2(item['당기순이익률'])}%)`
                                    : (item['매출액'] > 0 && item['당기순이익'] != null ? ` (순이익률 ${round2((item['당기순이익'] / item['매출액']) * 100)}%)` : '');
                                lineStr = `<b>${formatExactMoney(item['당기순이익'])}</b><span style="color:#cbd5e1; font-size:0.82rem;">${nim}</span>${normSuffix}`;
                            } else if (sName === '주봉주가') {
                                lineStr = `<b style="color:#4ade80;">${priceFormatter(item['price'])}</b>${normSuffix}`;
                            } else {
                                lineStr = `<b>${p.value != null ? p.value : '-'}</b>`;
                            }
                            html += `<div style="display:flex; justify-content:space-between; gap:16px; margin:3px 0;"><span>${dot}${sName}</span><span>${lineStr}</span></div>`;
                        });

                        let c = window.currentEpCorr;
                        if (c) {
                            html += `<div style="margin-top:6px; padding-top:5px; border-top:1px dashed #475569; font-size:0.79rem; color:#93c5fd;">📊 조회구간 주가 상관계수(r): 매출 <b>${formatCorrValue(c.rRev)}</b> | 영업이익 <b>${formatCorrValue(c.rOp)}</b> | 순이익 <b>${formatCorrValue(c.rNi)}</b></div>`;
                        }
                        return html;
                    }
                },
                series: [
                    {
                        name: '매출액 (TTM)',
                        type: 'line',
                        yAxisIndex: revAxisIdx,
                        step: false,
                        data: revData,
                        lineStyle: { color: '#38bdf8', width: 2 },
                        itemStyle: { color: '#38bdf8' },
                        areaStyle: { color: '#38bdf8', opacity: currentEpScaleMode === 'norm' ? 0.04 : 0.12 },
                        symbol: 'none'
                    },
                    {
                        name: '영업이익 (TTM)',
                        type: 'line',
                        yAxisIndex: opAxisIdx,
                        step: false,
                        data: opData,
                        lineStyle: { color: '#f59e0b', width: 2.8 },
                        itemStyle: { color: '#f59e0b' },
                        symbol: 'none'
                    },
                    {
                        name: '당기순이익 (TTM)',
                        type: 'line',
                        yAxisIndex: niAxisIdx,
                        step: false,
                        data: niData,
                        lineStyle: { color: '#c084fc', width: 2.2, type: 'dashed' },
                        itemStyle: { color: '#c084fc' },
                        symbol: 'none'
                    },
                    {
                        name: '주봉주가',
                        type: 'line',
                        yAxisIndex: priceAxisIdx,
                        data: priceData,
                        lineStyle: { color: '#00ff00', width: 2.3 },
                        itemStyle: { color: '#00ff00' },
                        symbol: 'none'
                    }
                ]
            });
        };

        window.renderEpHistoryChart(0, 100);

        const updateHistoryChart = () => {
            let chart = charts[13];
            if (!chart) return;
            let hData = window.currentHistoryData;
            if (!hData || hData.length === 0) return;

            setTimeout(() => {
                let opt = chart.getOption();
                let startPercent = 0;
                let endPercent = 100;
                let startIdx = 0;
                let endIdx = hData.length - 1;

                if (opt.dataZoom && opt.dataZoom[0]) {
                    startPercent = opt.dataZoom[0].start;
                    endPercent = opt.dataZoom[0].end;
                    startIdx = Math.floor(hData.length * startPercent / 100);
                    endIdx = Math.ceil(hData.length * endPercent / 100) - 1;
                    if (startIdx < 0) startIdx = 0;
                    if (endIdx >= hData.length) endIdx = hData.length - 1;
                }

                let sliced = hData.slice(startIdx, endIdx + 1);
                let corr = computeEpCorrelations(sliced);
                window.currentEpCorr = corr;
                renderEpCorrBadgesDOM(corr);

                let firstDate = new Date(hData[0].date || `${hData[0].Year}-01-01`);
                let lastDate = new Date(hData[hData.length - 1].date || `${hData[hData.length - 1].Year}-12-31`);
                let totalMonths = Math.max(1, Math.round((lastDate - firstDate) / (1000 * 60 * 60 * 24 * 30.4375)));

                let sDate = new Date(hData[startIdx].date || `${hData[startIdx].Year}-01-01`);
                let eDate = new Date(hData[endIdx].date || `${hData[endIdx].Year}-12-31`);
                let curMonths = Math.max(1, Math.round((eDate - sDate) / (1000 * 60 * 60 * 24 * 30.4375)));
                let isFull = (startIdx === 0 && endIdx >= hData.length - 1);

                let sStr = hData[startIdx].date || hData[startIdx].Year;
                let eStr = hData[endIdx].date || hData[endIdx].Year;
                let isLatestEnd = (endIdx >= hData.length - 1);

                updateBandPeriodUI(13, isFull ? totalMonths : curMonths, sStr, eStr, isFull, isLatestEnd);
                currentBandMonths[13] = isFull ? 'all' : curMonths;

                let latestP = hData[hData.length - 1]['price'];
                let latestPFormatted = latestP ? Math.round(latestP).toLocaleString() : '-';
                let modeLabel = currentEpScaleMode === 'multi'
                    ? '다중축 흐름비교'
                    : (currentEpScaleMode === 'single' ? '실적통합축 절대규모' : '0~100% 정규화 상관비교');
                let corrTitleText = corr.best
                    ? `주도지표: ${corr.best.label}(r=${formatCorrValue(corr.best.r)})`
                    : `상관계수 산출`;

                let seriesUpdate = [];
                if (currentEpScaleMode === 'norm') {
                    seriesUpdate = [
                        { data: buildNormalizedSeries(hData, '매출액', startIdx, endIdx) },
                        { data: buildNormalizedSeries(hData, '영업이익', startIdx, endIdx) },
                        { data: buildNormalizedSeries(hData, '당기순이익', startIdx, endIdx) },
                        { data: buildNormalizedSeries(hData, 'price', startIdx, endIdx) }
                    ];
                }

                chart.setOption({
                    title: {
                        text: withCorpTag(`13. 실적(TTM) & 주봉주가 히스토리 [${modeLabel} | ${corrTitleText}] (현재 주가: ${latestPFormatted}원)`),
                        left: 'center',
                        top: 0,
                        triggerEvent: true
                    },
                    ...(seriesUpdate.length > 0 ? { series: seriesUpdate } : {})
                });

                if (syncBandPeriods && !isSyncingZoom) {
                    if ((Date.now() - lastAlignPresetTrigger.ts) >= 250) {
                        currentValAlignActivePeriod = isFull ? 'all' : curMonths;
                        currentValAlignRange = {
                            startDate: sStr,
                            endDate: eStr,
                            months: isFull ? totalMonths : curMonths,
                            isFull,
                            isLatestEnd,
                            sourceLabel: '실적히스토리 기준'
                        };
                        renderValuationAlignPanel();
                    }
                    [9, 10, 11].forEach(targetIndex => {
                        let targetChart = charts[targetIndex];
                        if (targetChart && opt.dataZoom && opt.dataZoom[0]) {
                            isSyncingZoom = true;
                            targetChart.setOption({
                                dataZoom: [
                                    { type: 'inside', start: startPercent, end: endPercent },
                                    { type: 'slider', start: startPercent, end: endPercent }
                                ]
                            });
                            let targetKey = targetIndex === 9 ? 'PER' : (targetIndex === 10 ? 'PBR' : '배당수익률');
                            let targetPrefix = targetIndex === 9 ? '10. 주가수익비율 (PER) 밴드' : (targetIndex === 10 ? '11. 주가순자산비율 (PBR) 밴드' : '12. 주가배당수익률 (Dividend Yield) 밴드');
                            updateBands(targetIndex, targetKey, targetPrefix);
                        }
                    });
                    setTimeout(() => { isSyncingZoom = false; }, 80);
                }
            }, 50);
        };
        
        // --- 동적 줌(Zoom) 시 밴드 재계산 및 기간 표시 연동 ---
        const updateBands = (chartIndex, key, titlePrefix) => {
            let chart = charts[chartIndex];
            if (!chart) return;
            let activeBandData = window.currentBandData;
            if (!activeBandData || activeBandData.length === 0) return;
            setTimeout(() => {
                let opt = chart.getOption();
                let startIdx = 0;
                let endIdx = activeBandData.length - 1;
                
                if (opt.dataZoom && opt.dataZoom[0]) {
                    let startPercent = opt.dataZoom[0].start;
                    let endPercent = opt.dataZoom[0].end;
                    startIdx = Math.floor(activeBandData.length * startPercent / 100);
                    endIdx = Math.ceil(activeBandData.length * endPercent / 100) - 1;
                    if (startIdx < 0) startIdx = 0;
                    if (endIdx >= activeBandData.length) endIdx = activeBandData.length - 1;
                    if (endIdx < startIdx) endIdx = startIdx;
                }
                
                let sliced = activeBandData.slice(startIdx, endIdx + 1);
                let stats = calcBandStats(sliced, key);

                // UI 기간 배지 및 입력란 동기화
                let firstDate = new Date(activeBandData[0].date || `${activeBandData[0].Year}-01-01`);
                let lastDate = new Date(activeBandData[activeBandData.length - 1].date || `${activeBandData[activeBandData.length - 1].Year}-12-31`);
                let totalMonths = Math.max(1, Math.round((lastDate - firstDate) / (1000 * 60 * 60 * 24 * 30.4375)));

                let sDate = new Date(activeBandData[startIdx].date || `${activeBandData[startIdx].Year}-01-01`);
                let eDate = new Date(activeBandData[endIdx].date || `${activeBandData[endIdx].Year}-12-31`);
                let curMonths = Math.max(1, Math.round((eDate - sDate) / (1000 * 60 * 60 * 24 * 30.4375)));
                let isFull = (startIdx === 0 && endIdx >= activeBandData.length - 1);
                
                let sStr = activeBandData[startIdx].date || activeBandData[startIdx].Year;
                let eStr = activeBandData[endIdx].date || activeBandData[endIdx].Year;
                let isLatestEnd = (endIdx >= activeBandData.length - 1);
                
                updateBandPeriodUI(chartIndex, isFull ? totalMonths : curMonths, sStr, eStr, isFull, isLatestEnd);
                currentBandMonths[chartIndex] = isFull ? 'all' : curMonths;

                // 수동 슬라이더 줌 조작(과거 구간 슬라이딩 포함) 시 밸류에이션 방향성 진단 패널 & 상단 고정 바 실시간 연동
                if (!isSyncingZoom && (Date.now() - lastAlignPresetTrigger.ts) >= 250) {
                    const srcLabel = chartIndex === 9 ? 'PER 기준' : (chartIndex === 10 ? 'PBR 기준' : '배당률 기준');
                    currentValAlignActivePeriod = isFull ? 'all' : curMonths;
                    currentValAlignRange = {
                        startDate: sStr,
                        endDate: eStr,
                        months: isFull ? totalMonths : curMonths,
                        isFull,
                        isLatestEnd,
                        sourceLabel: srcLabel
                    };
                    let singleIdx = syncBandPeriods ? null : chartIndex;
                    renderValuationAlignPanel(null, singleIdx);
                }
                
                if (stats) {
                    let { max, p90, median, p10, min } = stats;
                    let unit = key === '배당수익률' ? '%' : '배';
                    let targetMax = d => calcConvertedPrice(key, d, max);
                    let targetP90 = d => calcConvertedPrice(key, d, p90);
                    let targetP10 = d => calcConvertedPrice(key, d, p10);
                    let targetMin = d => calcConvertedPrice(key, d, min);

                    let yAxisUpdate = [];
                    if (key === 'PER') {
                        if (p90 > 0 && (max / p90 > 3.0) && max > 150) {
                            yAxisUpdate = [{ max: Math.max(150, Math.ceil(p90 * 1.5)) }];
                        } else {
                            yAxisUpdate = [{ max: null }];
                        }
                    }

                    let simTitleSuffix = (isDySimActive && key === '배당수익률' && selectedDySimYear) ? ` [시뮬레이션: ${selectedDySimYear}년 DPS 반영]` : '';

                    chart.setOption({
                        title: { text: withCorpTag(`${titlePrefix} ${bandLabel}${simTitleSuffix} (현재 주가: ${currentPrice}원, 확대구간 중앙값: ${round2(median)}${unit})`), left: 'center', top: 0, triggerEvent: true },
                        ...(yAxisUpdate.length > 0 ? { yAxis: yAxisUpdate } : {}),
                        series: [
                            { data: activeBandData.map(() => round2(max)) },
                            { data: activeBandData.map(() => round2(p90)) },
                            { data: activeBandData.map(() => round2(median)) },
                            { data: activeBandData.map(() => round2(p10)) },
                            { data: activeBandData.map(() => round2(min)) },
                            (key === '배당수익률' ? { data: activeBandData.map(d => round2(d['배당수익률'])) } : {}),
                            {}, // 주가
                            { data: activeBandData.map(targetMax) },
                            { data: activeBandData.map(targetP90) },
                            { data: activeBandData.map(targetP10) },
                            { data: activeBandData.map(targetMin) }
                        ]
                    });
                } else {
                    let nullSeries = activeBandData.map(() => null);
                    let simTitleSuffix = (isDySimActive && key === '배당수익률' && selectedDySimYear) ? ` [시뮬레이션: ${selectedDySimYear}년 DPS 반영]` : '';
                    chart.setOption({
                        title: { text: withCorpTag(`${titlePrefix} ${bandLabel}${simTitleSuffix} (현재 주가: ${currentPrice}원, 확대구간 중앙값: -)`), left: 'center', top: 0, triggerEvent: true },
                        ...(key === 'PER' ? { yAxis: [{ max: null }] } : {}),
                        series: [
                            { data: nullSeries },
                            { data: nullSeries },
                            { data: nullSeries },
                            { data: nullSeries },
                            { data: nullSeries },
                            (key === '배당수익률' ? { data: activeBandData.map(d => round2(d['배당수익률'])) } : {}),
                            {}, // 주가
                            { data: nullSeries },
                            { data: nullSeries },
                            { data: nullSeries },
                            { data: nullSeries }
                        ]
                    });
                }

                // 슬라이더 조작 시 PER/PBR/배당수익률/실적&주가히스토리 전체 동기화
                if (syncBandPeriods && !isSyncingZoom) {
                    [9, 10, 11, 13].forEach(targetIndex => {
                        if (targetIndex !== chartIndex) {
                            let targetChart = charts[targetIndex];
                            if (targetChart && opt.dataZoom && opt.dataZoom[0]) {
                                isSyncingZoom = true;
                                targetChart.setOption({
                                    dataZoom: [
                                        { type: 'inside', start: opt.dataZoom[0].start, end: opt.dataZoom[0].end },
                                        { type: 'slider', start: opt.dataZoom[0].start, end: opt.dataZoom[0].end }
                                    ]
                                });
                                if (targetIndex === 13) {
                                    updateHistoryChart();
                                } else {
                                    let targetKey = targetIndex === 9 ? 'PER' : (targetIndex === 10 ? 'PBR' : '배당수익률');
                                    let targetPrefix = targetIndex === 9 ? '10. 주가수익비율 (PER) 밴드' : (targetIndex === 10 ? '11. 주가순자산비율 (PBR) 밴드' : '12. 주가배당수익률 (Dividend Yield) 밴드');
                                    updateBands(targetIndex, targetKey, targetPrefix);
                                }
                            }
                        }
                    });
                    setTimeout(() => { isSyncingZoom = false; }, 80);
                }
            }, 50);
        };

        window.updateBandChart = (chartIndex) => {
            if (chartIndex === 9) updateBands(9, 'PER', '10. 주가수익비율 (PER) 밴드');
            else if (chartIndex === 10) updateBands(10, 'PBR', '11. 주가순자산비율 (PBR) 밴드');
            else if (chartIndex === 11) updateBands(11, '배당수익률', '12. 주가배당수익률 (Dividend Yield) 밴드');
            else if (chartIndex === 13) updateHistoryChart();
        };

        charts[9].off('dataZoom');
        charts[9].on('dataZoom', () => updateBands(9, 'PER', '10. 주가수익비율 (PER) 밴드'));
        charts[10].off('dataZoom');
        charts[10].on('dataZoom', () => updateBands(10, 'PBR', '11. 주가순자산비율 (PBR) 밴드'));
        charts[11].off('dataZoom');
        charts[11].on('dataZoom', () => updateBands(11, '배당수익률', '12. 주가배당수익률 (Dividend Yield) 밴드'));
        if (charts[13]) {
            charts[13].off('dataZoom');
            charts[13].on('dataZoom', () => updateHistoryChart());
        }

        // 초기 기간 반영
        let initialPeriod = currentBandMonths[9] || 'all';
        lastAlignPresetTrigger = { months: initialPeriod, ts: Date.now() };
        currentValAlignActivePeriod = initialPeriod;
        currentValAlignRange = null;
        setBandPeriod(9, initialPeriod, true);
        setBandPeriod(10, initialPeriod, true);
        setBandPeriod(11, initialPeriod, true);
        setBandPeriod(13, initialPeriod, true);
        renderValuationAlignPanel();

    } else {
        // 과거 캐시 등 밴드 데이터가 없을 경우 Fallback
        window.cleanWeeklyBandData = [];
        let valAlignPanel = document.getElementById('valAlignPanel');
        if (valAlignPanel) valAlignPanel.style.display = 'none';
        updateIndividualBandCardBadges(null);

        let perToolbar = document.getElementById('perBandToolbar');
        let pbrToolbar = document.getElementById('pbrBandToolbar');
        let dyToolbar = document.getElementById('dyBandToolbar');
        let epToolbar = document.getElementById('epHistoryToolbar');
        if (perToolbar) perToolbar.style.display = 'none';
        if (pbrToolbar) pbrToolbar.style.display = 'none';
        if (dyToolbar) dyToolbar.style.display = 'none';
        if (epToolbar) epToolbar.style.display = 'none';

        applyOption(9, '10. 주가수익비율 (PER) 밴드', {
            xAxis: { type: 'category', data: xAxisData },
            yAxis: { type: 'value', name: 'PER(배)', scale: true },
            series: [
                { name: 'PER', type: 'line', data: viewData.map(d => round2(d['PER'])), areaStyle: { opacity: 0.2 }, tooltip: { valueFormatter: mulFormatter } }
            ]
        });
        applyOption(10, '11. 주가순자산비율 (PBR) 밴드', {
            xAxis: { type: 'category', data: xAxisData },
            yAxis: { type: 'value', name: 'PBR(배)', scale: true },
            series: [
                { name: 'PBR', type: 'line', data: viewData.map(d => round2(d['PBR'])), areaStyle: { opacity: 0.2 }, tooltip: { valueFormatter: mulFormatter } }
            ]
        });
        applyOption(11, '12. 주가배당수익률 (Dividend Yield) 밴드', {
            xAxis: { type: 'category', data: xAxisData },
            yAxis: { type: 'value', name: '배당수익률(%)', scale: true },
            series: [
                { name: '배당수익률', type: 'line', data: viewData.map(d => round2(d['배당수익률'])), areaStyle: { opacity: 0.2 }, tooltip: { valueFormatter: pctFormatter } }
            ]
        });
        let ttmFallback = (globalChartData && globalChartData.ttm_data && globalChartData.ttm_data.length > 0) ? globalChartData.ttm_data : viewData;
        let ttmFallbackX = ttmFallback.map(d => d.Year + (d.Quarter ? '.' + d.Quarter : ''));
        applyOption(13, '13. 실적(TTM) & 주가 히스토리', {
            xAxis: { type: 'category', data: ttmFallbackX },
            yAxis: [
                { type: 'value', name: '실적(원)', axisLabel: { formatter: yAxisFormatter }, scale: true },
                { type: 'value', name: '주가(원)', scale: true, splitLine: { show: false } }
            ],
            series: [
                { name: '매출액 (TTM)', type: 'line', data: ttmFallback.map(d => d['매출액']) },
                { name: '영업이익 (TTM)', type: 'line', data: ttmFallback.map(d => d['영업이익']) },
                { name: '당기순이익 (TTM)', type: 'line', data: ttmFallback.map(d => d['당기순이익']) },
                { name: '주봉주가', type: 'line', yAxisIndex: 1, data: ttmFallback.map(d => d['주가']) }
            ]
        });
    }

    // 차트 렌더링 직후 크기 동기화
    setTimeout(() => {
        charts.forEach(c => c && c.resize());
    }, 30);
}
