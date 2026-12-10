/* =========================================================================
   index_valuation.js
   글로벌 주요 지수(코스피 200 · S&P 500 · 나스닥 100 및 레지스트리 확장 지수)
   밸류에이션 대시보드 컨트롤러 · ECharts 밴드 렌더러 · Forward EPS 시뮬레이터
   ========================================================================= */

(function () {
    'use strict';

    // ---------------------------------------------------------------------
    // 1. 지표 메타데이터 & 도움말 모달 텍스트
    // ---------------------------------------------------------------------
    const IDX_METRIC_META = {
        PER: {
            title: '주가수익비율 (PER) 밴드',
            short: 'PER',
            unit: '배',
            invert: false,
            positiveOnly: true,
            colorCls: 'ind-per',
            purpose: '지수의 최근 12개월 이익(Trailing EPS) 대비 현재 지수 수준이 역사적으로 저평가인지 고평가인지 판별합니다.',
            action: '하위 10% 밴드 부근은 역사적 저평가 매수 영역, 상위 10% 부근은 고평가 경계 구간입니다. 이익 급변기에는 상단의 Forward EPS 시뮬레이터로 선행 PER을 함께 확인하세요.'
        },
        PBR: {
            title: '주가순자산비율 (PBR) 밴드',
            short: 'PBR',
            unit: '배',
            invert: false,
            positiveOnly: true,
            colorCls: 'ind-pbr',
            purpose: '지수의 순자산(BPS) 대비 가격 수준을 점검합니다. 특히 시클리컬 비중이 높은 코스피 200의 핵심 바닥 지표입니다.',
            action: '불황기에 이익이 급감해 PER이 왜곡될 때도 PBR은 견고한 하방 기준점이 됩니다. 코스피 200은 PBR 하위 10%(0.8~0.9배권)에서 강력한 중장기 바닥을 형성해 왔습니다.'
        },
        DY: {
            title: '배당수익률 (Dividend Yield) 밴드',
            short: '배당수익률',
            unit: '%',
            invert: true,
            positiveOnly: true,
            colorCls: 'ind-dy',
            purpose: '지수의 배당 안전마진과 주가 과열 여부를 확인합니다. (역방향 지표: 배당수익률이 높을수록 저평가)',
            action: '배당수익률이 상위 10% 밴드(고배당)에 도달하면 배당 하방 지지력이 강한 저평가 구간입니다. 반대로 하위 10%(저배당)는 지수 고평가 신호로 해석합니다.'
        },
        CAPE: {
            title: '경기조정 PER (Shiller CAPE) 밴드',
            short: 'CAPE',
            unit: '배',
            invert: false,
            positiveOnly: true,
            colorCls: 'ind-cape',
            purpose: '로버트 실러 교수의 10년 인플레이션 조정 평균 이익(E10)으로 지수를 나눠, 일시적 호황/불황의 이익 착시를 제거한 장기 밸류에이션 지표입니다.',
            action: '단기 1년 PER은 호황기 고점에서 오히려 낮아 보이는 함정이 있습니다. CAPE가 10년~초장기 상위 10%를 돌파하면 중장기 기대수익률 저하 및 버블 리스크를 경계해야 합니다.'
        },
        ERP: {
            title: '일드갭 / 주식위험프리미엄 (ERP) 밴드',
            short: '일드갭(ERP)',
            unit: '%p',
            invert: true,
            positiveOnly: false,
            colorCls: 'ind-erp',
            purpose: '주식 이익수익률(100 ÷ PER)에서 10년물 국채금리를 뺀 값으로, 무위험 채권 대비 주식시장의 상대적 매력도를 측정합니다. (역방향: 높을수록 주식 저평가)',
            action: '금리가 1%일 때와 5%일 때의 적정 PER은 다릅니다. 일드갭이 상위 10% 구간이면 채권 대비 주식이 매우 매력적인 구간이며, 0%p 부근이나 음수(-)로 내려가면 금리 부담에 따른 밸류에이션 조정 위험이 커집니다.'
        },
        ECY: {
            title: '실질금리 초과 CAPE 수익률 (ECY) 밴드',
            short: '실질 ECY',
            unit: '%p',
            invert: true,
            positiveOnly: false,
            colorCls: 'ind-ecy',
            purpose: '경기조정 이익수익률(100 ÷ CAPE)에서 10년물 물가연동국채(TIPS) 실질금리를 차감한 지표로, 인플레이션과 금리를 모두 보정한 장기 주식 초과수익 여력을 보여줍니다.',
            action: 'ECY가 높을수록(상위 10%) 향후 10년 주식의 실질 초과수익 기대치가 높고, ECY가 0%p 이하로 하락하면 실질금리 대비 밸류에이션 부담이 극심함을 의미합니다.'
        }
    };

    const IDX_EXTRA_HELP = {
        scorecard: {
            title: '3대 지수 고평가 · 저평가 종합 스코어카드 (0~100점)',
            purpose: '코스피 200, S&P 500, 나스닥 100의 현재 밸류에이션 위치를 선택된 기간(기본 10년) 내 역사적 백분위로 환산해 지수 성격에 맞는 가중치로 종합합니다. (0점 = 극저평가, 100점 = 과열)',
            action: '코스피 200은 PBR(35%)·일드갭(25%)·PER(25%)·배당(15%), S&P 500은 일드갭(35%)·CAPE(30%)·PER(25%)·배당(10%), 나스닥 100은 PER(45%)·일드갭(30%)·CAPE(15%)·ECY(10%) 가중치를 적용하며 결측 지표는 가용 지표 합 100%로 자동 보정합니다. 0~15 극저평가 / 15~35 저평가 / 35~65 적정 / 65~85 고평가 / 85~100 과열 경계로 판정합니다.'
        },
        align: {
            title: '지수 밸류에이션 밴드 주가 방향성 진단',
            purpose: '1년·3년·5년·10년·전체 구간마다 어떤 지표 밴드(PER·PBR·배당·CAPE·일드갭)가 지수의 실제 등락을 가장 잘 설명하고 평균회귀 적중도가 높았는지 정량 판정합니다.',
            action: '[밴드 적합도(추천)]은 펀더멘털 기준지수 설명력 R²(55%)와 저평가→반등·고평가→조정 평균회귀 적중도(45%)를 0~100점으로 결합합니다. 상단 기간 카드를 클릭하면 아래 모든 밴드 차트가 해당 기간으로 즉시 연동됩니다.'
        },
        fwdSim: {
            title: 'Forward EPS & 금리 시나리오 목표지수 시뮬레이터',
            purpose: '후행(Trailing) 실적 대신 향후 12개월 예상 EPS 컨센서스와 10년 국채금리 가정을 대입해 선행 PER·선행 일드갭의 역사적 위치와 밴드별 목표지수를 실시간으로 계산합니다.',
            action: 'KRX 선행PER 또는 WSJ Forward PE 기반 컨센서스 EPS가 자동 입력됩니다. -10%/+10%/+20% 버튼이나 직접 입력으로 이익 상향/하향 및 금리 인하/인상 시나리오별 적정 지수 범위를 점검해 보세요.'
        }
    };

    const IDX_PRESET_PERIODS = [12, 36, 60, 120, 'all'];
    const LEGEND_ICON_DASHED = 'path://M0,4 L6,4 L6,6.5 L0,6.5 Z M9,4 L15,4 L15,6.5 L9,6.5 Z M18,4 L24,4 L24,6.5 L18,6.5 Z';
    const LEGEND_ICON_SOLID  = 'path://M0,4 L24,4 L24,6.8 L0,6.8 Z';
    const LEGEND_ICON_THICK  = 'path://M0,3 L24,3 L24,7.5 L0,7.5 Z';

    // ---------------------------------------------------------------------
    // 2. 상태 관리
    // ---------------------------------------------------------------------
    const state = {
        appMode: 'stock',          // 'stock' | 'index'
        initialized: false,
        globalMonths: 120,         // 12 | 36 | 60 | 120 | 'all' | custom number
        selectedIndexKey: 'kospi200',
        summaryData: null,
        detailCache: {},           // key -> full payload
        activeDetail: null,
        chartInstances: {},        // metricKey -> echarts instance
        chartMonths: {},           // metricKey -> months or 'all'
        syncBands: true,
        isSyncingZoom: false,
        alignMode: 'fit',          // 'fit' | 'visual'
        activeRange: null,         // { startDate, endDate, months, isFull }
        simDefaults: { eps: null, ttmEps: null, rate: null }
    };

    // ---------------------------------------------------------------------
    // 3. 수학 / 통계 유틸 (My Stock과 동일한 선형 분위수 & 음수 ERP 지원)
    // ---------------------------------------------------------------------
    const isNum = (v) => v != null && typeof v === 'number' && isFinite(v);
    const isPos = (v) => isNum(v) && v > 0;
    const r2 = (v) => isNum(v) ? Math.round(v * 100) / 100 : null;
    const r1 = (v) => isNum(v) ? Math.round(v * 10) / 10 : null;

    function fmtNum(v, digits = 2) {
        if (!isNum(v)) return '-';
        return Number(v).toLocaleString('ko-KR', {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
        });
    }

    function fmtIndexPt(v) {
        if (!isNum(v)) return '-';
        const digits = Math.abs(v) >= 1000 ? 1 : 2;
        return Number(v).toLocaleString('ko-KR', {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
        });
    }

    function fmtUnit(v, unit) {
        if (!isNum(v)) return '-';
        const sign = (unit === '%p' && v > 0) ? '+' : '';
        return `${sign}${v.toFixed(2)}${unit}`;
    }

    function fmtPctSigned(v) {
        if (!isNum(v)) return '-';
        return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
    }

    function linearQuantile(sortedAsc, q) {
        if (!sortedAsc || sortedAsc.length === 0) return null;
        const n = sortedAsc.length;
        if (n === 1) return sortedAsc[0];
        const pos = (n - 1) * q;
        const lo = Math.floor(pos);
        const hi = Math.ceil(pos);
        if (lo === hi) return sortedAsc[lo];
        return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (pos - lo);
    }

    function calcMetricStats(rows, mk) {
        const meta = IDX_METRIC_META[mk];
        if (!rows || rows.length === 0 || !meta) return null;
        const vals = rows
            .map(d => d[mk])
            .filter(v => meta.positiveOnly ? isPos(v) : isNum(v))
            .sort((a, b) => a - b);
        if (vals.length === 0) return null;

        // 최신 유효값
        let cur = null;
        for (let i = rows.length - 1; i >= 0; i--) {
            const v = rows[i][mk];
            if (meta.positiveOnly ? isPos(v) : isNum(v)) {
                cur = v;
                break;
            }
        }
        let pctRaw = null;
        let overvalPct = null;
        if (isNum(cur)) {
            let le = 0;
            for (let i = 0; i < vals.length; i++) if (vals[i] <= cur) le++;
            pctRaw = (le / vals.length) * 100;
            overvalPct = meta.invert ? (100 - pctRaw) : pctRaw;
        }
        return {
            count: vals.length,
            current: r2(cur),
            min: r2(vals[0]),
            p10: r2(linearQuantile(vals, 0.10)),
            median: r2(linearQuantile(vals, 0.50)),
            p90: r2(linearQuantile(vals, 0.90)),
            max: r2(vals[vals.length - 1]),
            percentile_raw: r1(pctRaw),
            overval_percentile: r1(overvalPct),
            sortedVals: vals
        };
    }

    function calcImpliedIndexJS(mk, row, bandVal) {
        if (!row || !isNum(bandVal)) return null;
        let raw = null;
        if (mk === 'PER') {
            if (isPos(row.EPS) && bandVal > 0) raw = row.EPS * bandVal;
        } else if (mk === 'PBR') {
            if (isPos(row.BPS) && bandVal > 0) raw = row.BPS * bandVal;
        } else if (mk === 'DY') {
            if (isPos(row.DPS) && bandVal > 0) raw = row.DPS / (bandVal / 100);
        } else if (mk === 'CAPE') {
            if (isPos(row.E10) && bandVal > 0) raw = row.E10 * bandVal;
        } else if (mk === 'ERP') {
            if (isPos(row.EPS) && isNum(row.rate_10y)) {
                const reqY = row.rate_10y + bandVal;
                if (reqY > 0.5) raw = row.EPS * (100 / reqY);
            }
        } else if (mk === 'ECY') {
            if (isPos(row.E10) && isNum(row.real_rate_10y)) {
                const reqY = row.real_rate_10y + bandVal;
                if (reqY > 0.5) raw = row.E10 * (100 / reqY);
            }
        }
        if (!isPos(raw)) return null;
        return r2(raw);
    }

    function pearsonJS(xs, ys) {
        const pairs = [];
        for (let i = 0; i < xs.length; i++) {
            if (isNum(xs[i]) && isNum(ys[i])) pairs.push([xs[i], ys[i]]);
        }
        if (pairs.length < 5) return null;
        const n = pairs.length;
        let sx = 0, sy = 0;
        for (let i = 0; i < n; i++) { sx += pairs[i][0]; sy += pairs[i][1]; }
        const mx = sx / n, my = sy / n;
        let num = 0, dx2 = 0, dy2 = 0;
        for (let i = 0; i < n; i++) {
            const dx = pairs[i][0] - mx;
            const dy = pairs[i][1] - my;
            num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
        }
        if (dx2 <= 1e-12 || dy2 <= 1e-12) return null;
        return Math.max(-1, Math.min(1, num / Math.sqrt(dx2 * dy2)));
    }

    function varianceJS(arr) {
        if (!arr || arr.length < 2) return null;
        let s = 0;
        for (let i = 0; i < arr.length; i++) s += arr[i];
        const m = s / arr.length;
        let sq = 0;
        for (let i = 0; i < arr.length; i++) { const d = arr[i] - m; sq += d * d; }
        return sq / arr.length;
    }

    function sliceSeriesByMonths(series, months) {
        if (!series || series.length === 0) {
            return { slice: [], startDate: '', endDate: '', months: 0, isFull: true };
        }
        const firstStr = series[0].date;
        const lastStr = series[series.length - 1].date;
        const totalM = Math.max(1, Math.round((new Date(lastStr) - new Date(firstStr)) / (1000 * 60 * 60 * 24 * 30.4375)));
        if (months === 'all' || !months || Number(months) <= 0 || Number(months) >= totalM) {
            return { slice: series, startDate: firstStr, endDate: lastStr, months: totalM, isFull: true };
        }
        const m = parseInt(months, 10);
        const target = new Date(lastStr);
        target.setMonth(target.getMonth() - m);
        let idx = series.findIndex(d => new Date(d.date) >= target);
        if (idx === -1) idx = 0;
        const sl = series.slice(idx);
        return {
            slice: sl,
            startDate: sl[0].date,
            endDate: sl[sl.length - 1].date,
            months: m,
            isFull: false
        };
    }

    function sliceSeriesByDateRange(series, startDate, endDate, monthsHint, isFullHint) {
        if (!series || series.length === 0) return { slice: [], startDate: '', endDate: '', months: 0, isFull: true };
        if (isFullHint || !startDate || !endDate) return sliceSeriesByMonths(series, 'all');
        const sl = series.filter(d => d.date >= startDate && d.date <= endDate);
        if (sl.length < 5) return sliceSeriesByMonths(series, monthsHint || 'all');
        const calcM = Math.max(1, Math.round((new Date(sl[sl.length - 1].date) - new Date(sl[0].date)) / (1000 * 60 * 60 * 24 * 30.4375)));
        return {
            slice: sl,
            startDate: sl[0].date,
            endDate: sl[sl.length - 1].date,
            months: monthsHint || calcM,
            isFull: false
        };
    }

    function evaluateIndexAlignJS(slicedRows, metricKeys, minDy = 1.5, mode = state.alignMode) {
        const n = slicedRows ? slicedRows.length : 0;
        const h = n <= 32 ? 4 : (n <= 60 ? 8 : 13);
        const items = {};
        const prices = (slicedRows || []).map(d => d.price);

        const getGrade = (m, val) => {
            if (!isNum(val)) return { label: '산출불가', cls: 'grade-low' };
            if (m === 'fit') {
                if (val >= 70) return { label: '강한 적합', cls: 'grade-strong' };
                if (val >= 55) return { label: '양호 동조', cls: 'grade-good' };
                if (val >= 50) return { label: '약한 동조', cls: 'grade-weak' };
                return { label: '밴드 이탈/추세', cls: 'grade-low' };
            }
            if (val >= 0.70) return { label: '강한 동행', cls: 'grade-strong' };
            if (val >= 0.40) return { label: '뚜렷한 동행', cls: 'grade-good' };
            if (val >= 0.20) return { label: '약한 동행', cls: 'grade-weak' };
            return { label: '괴리/역행', cls: 'grade-low' };
        };

        (metricKeys || []).forEach(mk => {
            const meta = IDX_METRIC_META[mk];
            if (!meta) return;
            const vals = (slicedRows || []).map(d => d[mk]);
            const validVals = vals.map(v => (meta.positiveOnly ? (isPos(v) ? v : null) : (isNum(v) ? v : null)));
            const nonNull = validVals.filter(v => v != null).sort((a, b) => a - b);

            if (nonNull.length < 8) {
                items[mk] = {
                    key: mk, shortName: meta.short, fullName: meta.title, colorCls: meta.colorCls,
                    eligible: false, excludedReason: '데이터 미제공/부족',
                    r2: null, rev: null, fitScore: null, visAligned: null, visRaw: null,
                    primaryVal: null, grade: getGrade(mode, null)
                };
                return;
            }

            let eligible = true;
            let excludedReason = null;
            if (mk === 'DY') {
                const medDy = linearQuantile(nonNull, 0.5);
                if (medDy == null || medDy < minDy) {
                    eligible = false;
                    excludedReason = `저배당 참고 (중앙 ${r2(medDy)}% < ${minDy}%)`;
                }
            }

            // R²_band
            let r2Val = null;
            if (meta.positiveOnly) {
                const lp = [], lm = [];
                for (let i = 0; i < n; i++) {
                    if (isPos(prices[i]) && isPos(validVals[i])) {
                        lp.push(Math.log(prices[i]));
                        lm.push(Math.log(validVals[i]));
                    }
                }
                if (lp.length >= 6) {
                    const vp = varianceJS(lp), vm = varianceJS(lm);
                    if (vp > 1e-12) r2Val = 1 - (vm / vp);
                }
            } else {
                const medM = linearQuantile(nonNull, 0.5);
                const lp = [], lr = [];
                for (let i = 0; i < n; i++) {
                    const p = prices[i];
                    const fair = calcImpliedIndexJS(mk, slicedRows[i], medM);
                    if (isPos(p) && isPos(fair)) {
                        lp.push(Math.log(p));
                        lr.push(Math.log(p / fair));
                    }
                }
                if (lp.length >= 6) {
                    const vp = varianceJS(lp), vr = varianceJS(lr);
                    if (vp > 1e-12) r2Val = 1 - (vr / vp);
                }
            }

            // Reversion
            let revVal = null;
            if (n >= h + 6) {
                const xs = [], ys = [];
                for (let i = 0; i < n - h; i++) {
                    const p0 = prices[i], p1 = prices[i + h], m = validVals[i];
                    if (isPos(p0) && isPos(p1) && m != null) {
                        xs.push(meta.positiveOnly ? Math.log(m) : m);
                        ys.push(Math.log(p1 / p0));
                    }
                }
                const r = pearsonJS(xs, ys);
                if (r != null) revVal = meta.invert ? r : -r;
            }

            let fitScore = null;
            if (isNum(r2Val) && isNum(revVal)) {
                const raw = 0.55 * Math.max(-1, Math.min(1, r2Val)) + 0.45 * revVal;
                fitScore = r1((raw + 1) * 50);
            }

            // Visual correlation
            const vpVis = [], vmVis = [];
            for (let i = 0; i < n; i++) {
                if (isPos(prices[i]) && validVals[i] != null) {
                    vpVis.push(prices[i]);
                    vmVis.push(validVals[i]);
                }
            }
            const rawR = pearsonJS(vpVis, vmVis);
            const visAligned = rawR != null ? (meta.invert ? -rawR : rawR) : null;
            const primaryVal = (mode === 'fit') ? fitScore : visAligned;

            items[mk] = {
                key: mk,
                shortName: meta.short,
                fullName: meta.title,
                colorCls: meta.colorCls,
                invert: meta.invert,
                eligible,
                excludedReason,
                r2: r2(r2Val),
                rev: r2(revVal),
                fitScore,
                visAligned: r2(visAligned),
                visRaw: r2(rawR),
                primaryVal,
                grade: getGrade(mode, primaryVal),
                perInversionWarn: (mk === 'PER' && rawR != null && rawR < 0)
            };
        });

        const ranked = Object.values(items)
            .filter(it => it.eligible && isNum(it.primaryVal))
            .sort((a, b) => b.primaryVal - a.primaryVal);

        const winner = ranked.length > 0 ? ranked[0] : null;
        return { winner, winnerKey: winner ? winner.key : null, items, ranked };
    }

    function formatPeriodLabel(months, isFull) {
        if (isFull || months === 'all') return `전체(${months === 'all' ? '최대' : months + '개월'})`;
        const m = parseInt(months, 10);
        if (m % 12 === 0) return `${m / 12}년(${m}개월)`;
        return `${m}개월`;
    }

    // ---------------------------------------------------------------------
    // 4. 모드 전환 & 로딩 오버레이
    // ---------------------------------------------------------------------
    function setLoading(show, msg) {
        const overlay = document.getElementById('loadingOverlay');
        const msgEl = document.getElementById('loadingMessage');
        if (!overlay) return;
        if (show) {
            if (msgEl && msg) msgEl.innerHTML = msg;
            overlay.style.display = 'flex';
        } else {
            overlay.style.display = 'none';
        }
    }

    function switchAppMode(mode) {
        state.appMode = mode === 'index' ? 'index' : 'stock';
        const isIdx = state.appMode === 'index';

        const btnStock = document.getElementById('btnModeStock');
        const btnIndex = document.getElementById('btnModeIndex');
        if (btnStock) btnStock.classList.toggle('active', !isIdx);
        if (btnIndex) btnIndex.classList.toggle('active', isIdx);

        const toggleEl = (id, show, disp = 'block') => {
            const el = document.getElementById(id);
            if (el) el.style.display = show ? disp : 'none';
        };

        toggleEl('stockTopLeftControls', !isIdx, 'flex');
        toggleEl('stockTopRightControls', !isIdx, 'flex');
        toggleEl('stockModeContainer', !isIdx, 'block');

        toggleEl('indexTopLeftControls', isIdx, 'flex');
        toggleEl('indexTopRightControls', isIdx, 'flex');
        toggleEl('indexModeContainer', isIdx, 'flex');

        if (isIdx) {
            if (!state.initialized) {
                state.initialized = true;
                loadIndexDashboard(false);
            } else {
                setTimeout(() => resizeAllIndexCharts(), 50);
            }
        } else {
            setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
        }
    }

    function resizeAllIndexCharts() {
        Object.values(state.chartInstances).forEach(ch => {
            if (ch && !ch.isDisposed()) ch.resize();
        });
    }

    window.addEventListener('resize', () => {
        if (state.appMode === 'index') resizeAllIndexCharts();
    });

    // ---------------------------------------------------------------------
    // 5. 데이터 Fetch & 전체 대시보드 로드
    // ---------------------------------------------------------------------
    async function loadIndexDashboard(refresh = false) {
        setLoading(
            true,
            refresh
                ? '글로벌 3대 지수(코스피 200 · S&P 500 · 나스닥 100) 데이터를 최신화 중입니다...<br><small>KRX / Shiller / WorldPERatio / WSJ / FRED 원천 데이터를 동기화하고 있습니다.</small>'
                : '글로벌 3대 지수 밸류에이션 데이터를 불러오는 중입니다...<br><small>당일 캐시가 있으면 즉시 표시되며, 최초 조회 시 약 5~15초 소요됩니다.</small>'
        );
        try {
            const mParam = state.globalMonths === 'all' ? 'all' : String(state.globalMonths);
            const sumRes = await fetch(`/api/indices/summary?months=${encodeURIComponent(mParam)}&refresh=${refresh}`);
            if (!sumRes.ok) throw new Error(`요약 API 오류 (${sumRes.status})`);
            const summary = await sumRes.json();
            state.summaryData = summary;
            if (refresh) state.detailCache = {};

            renderIndexScorecard(summary);

            // 선택 지수가 유효하지 않으면 첫 번째 지수 선택
            const keys = (summary.items || []).map(x => x.index_key);
            if (!keys.includes(state.selectedIndexKey) && keys.length > 0) {
                state.selectedIndexKey = keys[0];
            }
            await selectIndex(state.selectedIndexKey, refresh, true);

            const badge = document.getElementById('idxUpdatedBadge');
            if (badge && summary.generated_at) {
                badge.textContent = `기준 갱신: ${summary.generated_at.replace('T', ' ')}`;
                badge.style.display = 'inline-flex';
            }
        } catch (err) {
            console.error(err);
            alert('글로벌 지수 데이터를 불러오는 중 오류가 발생했습니다: ' + err.message);
        } finally {
            setLoading(false);
        }
    }

    async function selectIndex(indexKey, refresh = false, silentLoading = false) {
        state.selectedIndexKey = indexKey;
        // 스코어카드 active 표시 업데이트
        document.querySelectorAll('.idx-score-card').forEach(el => {
            el.classList.toggle('active', el.dataset.key === indexKey);
        });

        const mParam = state.globalMonths === 'all' ? 'all' : String(state.globalMonths);
        const cacheKey = `${indexKey}::${mParam}`;
        if (!refresh && state.detailCache[cacheKey]) {
            state.activeDetail = state.detailCache[cacheKey];
            renderActiveIndexDetail();
            return;
        }

        if (!silentLoading) {
            setLoading(true, `'${indexKey}' 상세 주봉 밸류에이션 밴드를 불러오는 중입니다...`);
        }
        try {
            const res = await fetch(`/api/indices/${encodeURIComponent(indexKey)}?months=${encodeURIComponent(mParam)}&refresh=${refresh}`);
            if (!res.ok) throw new Error(`지수 상세 조회 실패 (${res.status})`);
            const data = await res.json();
            state.detailCache[cacheKey] = data;
            state.activeDetail = data;
            renderActiveIndexDetail();
        } catch (err) {
            console.error(err);
            alert('지수 상세 데이터를 불러오지 못했습니다: ' + err.message);
        } finally {
            if (!silentLoading) setLoading(false);
        }
    }

    function setGlobalIndexPeriod(months) {
        state.globalMonths = months === 'all' ? 'all' : parseInt(months, 10);
        document.querySelectorAll('#idxGlobalPeriodBtns .btn-period').forEach(btn => {
            const bm = btn.dataset.months;
            btn.classList.toggle('active', String(state.globalMonths) === String(bm));
        });
        loadIndexDashboard(false);
    }

    function refreshAllIndices() {
        loadIndexDashboard(true);
    }

    // ---------------------------------------------------------------------
    // 6. 3대 지수 통합 스코어카드 렌더링
    // ---------------------------------------------------------------------
    function renderIndexScorecard(summary) {
        const grid = document.getElementById('idxScorecardGrid');
        const sub = document.getElementById('idxScorecardSub');
        if (!grid) return;

        const mLabel = state.globalMonths === 'all' ? '전체(초장기)' : formatPeriodLabel(state.globalMonths, false);
        if (sub) {
            sub.textContent = `기준 윈도우: ${mLabel} · 역사적 백분위 가중 종합 점수 (0점 극저평가 ~ 100점 과열) · 카드를 클릭하면 아래 상세 밴드 차트가 전환됩니다.`;
        }

        const items = summary.items || [];
        grid.innerHTML = items.map(item => {
            const k = item.index_key;
            const activeCls = k === state.selectedIndexKey ? 'active' : '';
            if (item.status !== 'success') {
                return `
                    <div class="idx-score-card ${activeCls}" data-key="${k}">
                        <div class="idx-card-head">
                            <span class="idx-card-name">${item.meta ? item.meta.name : k}</span>
                            <span class="idx-signal-pill sig-unknown">오류</span>
                        </div>
                        <p style="color:#f87171;font-size:0.82rem;margin:0;">${item.error || '수집 실패'}</p>
                    </div>`;
            }

            const meta = item.meta;
            const latest = item.latest || {};
            const comp = item.composite || {};
            const sig = comp.signal || { grade: '판정불가', code: 'unknown', color: '#94a3b8', comment: '' };
            const score = isNum(comp.score) ? comp.score : null;
            const scoreLeft = score != null ? Math.max(2, Math.min(98, score)) : 50;
            const stats = item.band_stats || {};
            const src = item.source_info || {};
            const mktCls = meta.market === 'KR' ? 'mkt-kr' : 'mkt-us';

            // 지수별 핵심 미니 4칸 구성
            const miniKeys = meta.charts.slice(0, 4);
            const miniHtml = miniKeys.map(mk => {
                const mMeta = IDX_METRIC_META[mk];
                const st = stats[mk];
                const valText = st && isNum(st.current) ? fmtUnit(st.current, mMeta.unit) : (src.is_fallback ? 'KRX대기' : '-');
                const subText = (mk === 'PER' && isPos(latest.FWD_PER))
                    ? `선행 ${latest.FWD_PER.toFixed(1)}배`
                    : (st && isNum(st.overval_percentile) ? `고평가 ${st.overval_percentile.toFixed(0)}%` : '미제공');
                return `
                    <div class="idx-mini-box">
                        <span class="idx-mini-k">${mMeta.short}</span>
                        <span class="idx-mini-v">${valText}</span>
                        <span class="idx-mini-sub">${subText}</span>
                    </div>`;
            }).join('');

            return `
                <div class="idx-score-card ${activeCls}" data-key="${k}" onclick="selectIndex('${k}')">
                    <div class="idx-card-head">
                        <div class="idx-card-name-wrap">
                            <span class="idx-market-tag ${mktCls}">${meta.market}</span>
                            <span class="idx-card-name">${meta.name}</span>
                        </div>
                        <span class="idx-signal-pill sig-${sig.code}">${sig.grade}</span>
                    </div>
                    <div class="idx-card-price-row">
                        <span class="idx-card-price">${fmtIndexPt(latest.price)} <small style="font-size:0.72rem;color:#94a3b8;font-weight:600;">pt</small></span>
                        <span class="idx-card-date">기준 주봉 ${latest.date || '-'}</span>
                    </div>
                    <div class="idx-gauge-wrap">
                        <div class="idx-gauge-labels">
                            <span class="idx-gauge-score" style="color:${sig.color};">종합 ${score != null ? score.toFixed(1) + '점' : '-'}</span>
                            <span class="idx-gauge-comment">${sig.comment || ''}</span>
                        </div>
                        <div class="idx-gauge-track">
                            <div class="idx-gauge-marker" style="left:${scoreLeft}%;"></div>
                        </div>
                    </div>
                    <div class="idx-mini-metrics">${miniHtml}</div>
                    <div class="idx-card-foot">
                        <span class="idx-source-pill ${src.is_fallback ? 'is-fallback' : ''}" title="${src.detail || ''}">${src.badge_text || ''}</span>
                        <span>상세 보기 →</span>
                    </div>
                </div>`;
        }).join('');
    }

    // ---------------------------------------------------------------------
    // 7. 선택 지수 상세 영역 렌더링 (KPI + 출처배너 + 방향성진단 + 시뮬레이터 + 차트)
    // ---------------------------------------------------------------------
    function renderActiveIndexDetail() {
        const d = state.activeDetail;
        if (!d) return;

        const headerTitle = document.getElementById('idxHeaderTitle');
        if (headerTitle) {
            headerTitle.textContent = `${d.meta.name} (${d.meta.english_name}) 밸류에이션`;
        }

        // 선택 기간 초기화
        state.chartMonths = {};
        (d.meta.charts || []).forEach(mk => {
            state.chartMonths[mk] = state.globalMonths;
        });
        const initSlice = sliceSeriesByMonths(d.series, state.globalMonths);
        state.activeRange = {
            startDate: initSlice.startDate,
            endDate: initSlice.endDate,
            months: initSlice.months,
            isFull: initSlice.isFull
        };

        renderDetailKpiAndBanner(d);
        renderIndexAlignPanel();
        initIndexFwdSim();
        renderIndexBandCharts();
    }

    function renderDetailKpiAndBanner(d) {
        const kpi = document.getElementById('idxDetailKpiStrip');
        const banner = document.getElementById('idxSourceBanner');
        const L = d.latest || {};
        const fwd = d.forward_snapshot || {};
        const comp = d.composite || {};
        const sig = comp.signal || {};

        if (kpi) {
            const chips = [
                { label: `${d.meta.name} 현재지수`, val: `${fmtIndexPt(L.price)} pt` },
                {
                    label: '종합 스코어',
                    val: isNum(comp.score) ? `${comp.score.toFixed(1)}점 (${sig.grade})` : '-',
                    color: sig.color
                },
                {
                    label: 'Trailing / Forward PER',
                    val: `${isNum(L.PER) ? L.PER.toFixed(2) + '배' : '-'} / ${isPos(L.FWD_PER) ? L.FWD_PER.toFixed(2) + '배' : '-'}`
                }
            ];
            if (d.meta.charts.includes('PBR')) {
                chips.push({
                    label: 'PBR / 내재 ROE',
                    val: `${isNum(L.PBR) ? L.PBR.toFixed(2) + '배' : '-'} / ${isNum(L.ROE) ? L.ROE.toFixed(1) + '%' : '-'}`
                });
            }
            if (d.meta.charts.includes('CAPE')) {
                chips.push({
                    label: 'Shiller CAPE',
                    val: isNum(L.CAPE) ? `${L.CAPE.toFixed(2)}배` : '-'
                });
            }
            chips.push({
                label: '배당수익률 (DY)',
                val: isNum(L.DY) ? `${L.DY.toFixed(2)}%` : (isNum(fwd.div_yield) ? `${fwd.div_yield.toFixed(2)}% (참고)` : '-')
            });
            chips.push({
                label: `${d.meta.rate_label}`,
                val: isNum(L.rate_10y) ? `${L.rate_10y.toFixed(2)}%` : '-'
            });
            chips.push({
                label: '일드갭 (ERP)',
                val: isNum(L.ERP) ? fmtUnit(L.ERP, '%p') : '-',
                color: isNum(L.ERP) ? (L.ERP >= 0 ? '#4ade80' : '#f87171') : null
            });
            if (d.meta.charts.includes('ECY')) {
                chips.push({
                    label: '실질 ECY (TIPS 대비)',
                    val: isNum(L.ECY) ? fmtUnit(L.ECY, '%p') : '-',
                    color: isNum(L.ECY) ? (L.ECY >= 0 ? '#2dd4bf' : '#f87171') : null
                });
            }

            kpi.innerHTML = chips.map(c => `
                <div class="kpi-chip">
                    <span class="kpi-label">${c.label}</span>
                    <strong${c.color ? ` style="color:${c.color};"` : ''}>${c.val}</strong>
                </div>`).join('');
            kpi.style.display = 'flex';
        }

        if (banner) {
            const src = d.source_info || {};
            if (src.is_fallback) {
                banner.className = 'idx-source-banner banner-warn';
                banner.innerHTML = `
                    <div>
                        <strong>⚠️ 코스피 200 공개 소스 폴백 모드 작동 중</strong> — ${src.detail || ''}<br>
                        <small>로컬 <code>e:\\antigravity-work\\my-stock\\.env</code> 파일에 <code>KRX_ID=본인아이디</code>, <code>KRX_PW=본인비밀번호</code>를 추가한 뒤 상단 <strong>[데이터 최신화]</strong>를 누르면 KRX 공식 일별 PER·선행PER·PBR·배당수익률이 자동 활성화됩니다.</small>
                    </div>
                    <span>가용 구간: ${d.window.full_start_date} ~ ${d.window.full_end_date}</span>`;
            } else {
                banner.className = 'idx-source-banner banner-ok';
                banner.innerHTML = `
                    <div>
                        <strong>✓ 데이터 출처:</strong> ${src.badge_text} &nbsp;·&nbsp; <small>${src.detail || d.meta.description}</small>
                    </div>
                    <span>전체 가용 주봉: ${d.window.full_start_date} ~ ${d.window.full_end_date} (${d.window.total_weeks.toLocaleString()}주)</span>`;
            }
            banner.style.display = 'flex';
        }
    }

    // ---------------------------------------------------------------------
    // 8. 밸류에이션 밴드 주가 방향성 진단 패널
    // ---------------------------------------------------------------------
    function setIndexAlignMode(mode) {
        state.alignMode = mode === 'visual' ? 'visual' : 'fit';
        document.querySelectorAll('#idxValAlignModeBtns .btn-period').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === state.alignMode);
        });
        renderIndexAlignPanel();
    }

    function renderIndexAlignPanel() {
        const d = state.activeDetail;
        const panel = document.getElementById('idxValAlignPanel');
        const matrixEl = document.getElementById('idxValPeriodMatrix');
        const detailEl = document.getElementById('idxValAlignDetail');
        if (!d || !panel || !matrixEl || !detailEl) return;

        panel.style.display = 'block';
        const titleEl = document.getElementById('idxValAlignTitle');
        if (titleEl) titleEl.textContent = `🎯 ${d.meta.name} 밸류에이션 밴드 주가 방향성 진단`;

        const alignMetrics = d.meta.align_metrics || d.meta.charts || ['PER'];
        const minDy = d.meta.min_dy_for_align || 1.5;

        // 5개 프리셋 기간 매트릭스
        const curKey = state.activeRange && state.activeRange.isFull ? 'all' : String(state.activeRange ? state.activeRange.months : state.globalMonths);
        matrixEl.innerHTML = IDX_PRESET_PERIODS.map(pm => {
            const sl = sliceSeriesByMonths(d.series, pm);
            const ev = evaluateIndexAlignJS(sl.slice, alignMetrics, minDy, state.alignMode);
            const w = ev.winner;
            const pKey = pm === 'all' ? 'all' : String(pm);
            const isAct = pKey === curKey;
            const pLabel = pm === 'all' ? `전체 (${Math.round(sl.months / 12)}년)` : `${pm / 12}년 (${pm}M)`;
            const scoreStr = w
                ? (state.alignMode === 'fit' ? `${w.fitScore.toFixed(1)}점` : `r=${w.visAligned >= 0 ? '+' : ''}${w.visAligned.toFixed(2)}`)
                : '-';
            const subStr = w ? `${w.grade.label} · ${sl.startDate.slice(0, 7)}~` : '데이터 부족';

            return `
                <button type="button" class="val-period-chip ${isAct ? 'active' : ''}" onclick="onClickIndexAlignPreset('${pKey}')">
                    <div class="val-chip-top">
                        <span class="val-chip-period">${pLabel}</span>
                        <span class="val-chip-grade-dot ${w ? w.grade.cls : 'grade-low'}"></span>
                    </div>
                    <div class="val-chip-winner">
                        <span class="val-ind-pill ${w ? w.colorCls : 'ind-none'}">${w ? w.shortName : '산출불가'}</span>
                        <span class="val-chip-score">${scoreStr}</span>
                    </div>
                    <span class="val-chip-sub">${subStr}</span>
                </button>`;
        }).join('');

        // 현재 활성 구간 상세 비교
        const activeSl = state.activeRange
            ? sliceSeriesByDateRange(d.series, state.activeRange.startDate, state.activeRange.endDate, state.activeRange.months, state.activeRange.isFull)
            : sliceSeriesByMonths(d.series, state.globalMonths);
        const curEv = evaluateIndexAlignJS(activeSl.slice, alignMetrics, minDy, state.alignMode);
        const w = curEv.winner;

        const periodDesc = `${formatPeriodLabel(activeSl.months, activeSl.isFull)} (${activeSl.startDate} ~ ${activeSl.endDate})`;
        const wScoreTxt = w
            ? (state.alignMode === 'fit' ? `${w.fitScore.toFixed(1)}점` : `동행 r=${w.visAligned >= 0 ? '+' : ''}${w.visAligned.toFixed(2)}`)
            : '';

        const cardsHtml = alignMetrics.map(mk => {
            const it = curEv.items[mk];
            if (!it) return '';
            const isW = curEv.winnerKey === mk;
            const barPct = state.alignMode === 'fit'
                ? (isNum(it.fitScore) ? Math.max(0, Math.min(100, it.fitScore)) : 0)
                : (isNum(it.visAligned) ? Math.max(0, Math.min(100, (it.visAligned + 1) * 50)) : 0);
            const valLabel = state.alignMode === 'fit'
                ? (isNum(it.fitScore) ? `${it.fitScore.toFixed(1)}점` : '-')
                : (isNum(it.visAligned) ? `r = ${it.visAligned >= 0 ? '+' : ''}${it.visAligned.toFixed(2)}` : '-');

            let badge = '';
            if (isW) badge = '<span class="val-tag-winner">1위 주지표</span>';
            else if (!it.eligible) badge = `<span class="val-tag-muted">${it.excludedReason || '제외'}</span>`;
            else if (it.perInversionWarn) badge = '<span class="val-tag-warn">PER 역행 주의</span>';

            const subStats = isNum(it.r2) || isNum(it.rev)
                ? `설명력 R² ${isNum(it.r2) ? it.r2.toFixed(2) : '-'} · 평균회귀 ${isNum(it.rev) ? (it.rev >= 0 ? '+' : '') + it.rev.toFixed(2) : '-'}`
                : (it.excludedReason || '산출 불가');

            return `
                <div class="val-metric-card ${isW ? 'is-winner ' + it.colorCls : ''} ${!it.eligible ? 'is-excluded' : ''}" onclick="scrollToIndexBandCard('${mk}')">
                    <div class="val-metric-top">
                        <span class="val-metric-name">${it.shortName} ${badge}</span>
                        <span class="val-metric-score">${valLabel}</span>
                    </div>
                    <div class="val-metric-bar-track">
                        <div class="val-metric-bar-fill ${it.eligible ? it.colorCls : 'ind-none'}" style="width:${barPct}%;"></div>
                    </div>
                    <div class="val-metric-sub">
                        <span>${subStats}</span>
                        <span class="val-metric-jump">차트 이동 ↓</span>
                    </div>
                </div>`;
        }).join('');

        detailEl.innerHTML = `
            <div class="val-detail-headline">
                <div class="val-headline-main">
                    <span class="val-headline-period">[${periodDesc}]</span>
                    <span>주도 밸류에이션 밴드:</span>
                    <span class="val-headline-winner val-ind-pill ${w ? w.colorCls : 'ind-none'}">${w ? w.shortName : '산출불가'}</span>
                    ${w ? `<span class="val-grade-pill ${w.grade.cls}">${w.grade.label} (${wScoreTxt})</span>` : ''}
                </div>
                <span class="val-headline-note">카드를 클릭하면 아래 해당 밴드 차트로 이동합니다.</span>
            </div>
            <div class="val-metric-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
                ${cardsHtml}
            </div>`;

        // 개별 차트 툴바의 방향성 배지 갱신
        (d.meta.charts || []).forEach(mk => {
            const bEl = document.getElementById(`idxAlignBadge_${mk}`);
            const cardEl = document.getElementById(`idxBandCard_${mk}`);
            const it = curEv.items[mk];
            if (!bEl) return;
            if (!it || !isNum(it.primaryVal)) {
                bEl.textContent = '';
                bEl.className = 'band-align-badge';
                if (cardEl) cardEl.classList.remove('band-card-winner');
                return;
            }
            const isW = curEv.winnerKey === mk;
            const valTxt = state.alignMode === 'fit' ? `${it.fitScore.toFixed(1)}점` : `r=${it.visAligned >= 0 ? '+' : ''}${it.visAligned.toFixed(2)}`;
            if (isW) {
                bEl.textContent = `★ 1위 주지표 · ${valTxt}`;
                bEl.className = 'band-align-badge is-winner';
            } else if (!it.eligible) {
                bEl.textContent = `참고 · ${valTxt}`;
                bEl.className = 'band-align-badge is-excluded';
            } else if (it.perInversionWarn) {
                bEl.textContent = `PER 역행 · ${valTxt}`;
                bEl.className = 'band-align-badge is-warn';
            } else {
                bEl.textContent = `적합도 ${valTxt}`;
                bEl.className = 'band-align-badge is-normal';
            }
            if (cardEl) cardEl.classList.toggle('band-card-winner', isW);
        });
    }

    function onClickIndexAlignPreset(pKey) {
        const m = pKey === 'all' ? 'all' : parseInt(pKey, 10);
        const d = state.activeDetail;
        if (!d) return;
        const firstMk = (d.meta.charts || [])[0];
        if (firstMk) setIndexBandPeriod(firstMk, m, true);
    }

    function scrollToIndexBandCard(mk) {
        const card = document.getElementById(`idxBandCard_${mk}`);
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('band-card-flash');
        void card.offsetWidth;
        card.classList.add('band-card-flash');
    }

    // ---------------------------------------------------------------------
    // 9. Forward EPS & 금리 시나리오 목표지수 시뮬레이터
    // ---------------------------------------------------------------------
    function initIndexFwdSim() {
        const d = state.activeDetail;
        const panel = document.getElementById('idxFwdSimPanel');
        if (!d || !panel) return;

        const L = d.latest || {};
        const fwd = d.forward_snapshot || {};
        const ttmEps = isPos(L.EPS) ? L.EPS : null;
        const fwdEps = isPos(fwd.forward_eps) ? fwd.forward_eps : ttmEps;
        const curRate = isNum(L.rate_10y) ? L.rate_10y : null;

        if (!isPos(fwdEps)) {
            panel.style.display = 'none';
            return;
        }

        panel.style.display = 'block';
        state.simDefaults = { eps: r2(fwdEps), ttmEps: r2(ttmEps), rate: r2(curRate) };

        const titleEl = document.getElementById('idxFwdSimTitle');
        const srcTag = document.getElementById('idxFwdSimSourceTag');
        const rateLabel = document.getElementById('idxFwdRateLabel');
        const epsInput = document.getElementById('idxFwdEpsInput');
        const rateInput = document.getElementById('idxFwdRateInput');
        const epsHint = document.getElementById('idxFwdEpsHint');
        const rateHint = document.getElementById('idxFwdRateHint');

        if (titleEl) titleEl.textContent = `🧮 ${d.meta.name} Forward EPS & 금리 시나리오 목표지수 시뮬레이터`;
        if (srcTag) {
            srcTag.textContent = isPos(fwd.forward_eps)
                ? `자동 프리필: ${fwd.source || '컨센서스'} 선행 PER ${fwd.forward_pe}배 기준 (${fwd.as_of || ''})`
                : '컨센서스 미제공으로 Trailing EPS 기준 프리필 · 예상치를 직접 입력해 보세요';
        }
        if (rateLabel) rateLabel.textContent = `가정 ${d.meta.rate_label} (%)`;
        if (epsInput) epsInput.value = state.simDefaults.eps != null ? state.simDefaults.eps.toFixed(2) : '';
        if (rateInput) rateInput.value = state.simDefaults.rate != null ? state.simDefaults.rate.toFixed(2) : '';
        if (epsHint) {
            const gPct = (ttmEps && fwdEps) ? ((fwdEps / ttmEps - 1) * 100) : null;
            epsHint.textContent = `현재 Trailing EPS: ${fmtNum(ttmEps, 2)} pt` +
                (isNum(gPct) ? ` · 컨센서스 EPS 성장률: ${fmtPctSigned(gPct)}` : '');
        }
        if (rateHint) {
            rateHint.textContent = `현재 ${d.meta.rate_label}: ${isNum(curRate) ? curRate.toFixed(2) + '%' : '-'}`;
        }

        recalcIndexFwdSim();
    }

    function resetIndexFwdSim() {
        const epsInput = document.getElementById('idxFwdEpsInput');
        const rateInput = document.getElementById('idxFwdRateInput');
        if (epsInput && state.simDefaults.eps != null) epsInput.value = state.simDefaults.eps.toFixed(2);
        if (rateInput && state.simDefaults.rate != null) rateInput.value = state.simDefaults.rate.toFixed(2);
        recalcIndexFwdSim();
    }

    function nudgeIndexFwdEps(pctFromTtm) {
        const base = state.simDefaults.ttmEps || state.simDefaults.eps;
        if (!isPos(base)) return;
        const epsInput = document.getElementById('idxFwdEpsInput');
        if (epsInput) {
            epsInput.value = (base * (1 + pctFromTtm / 100)).toFixed(2);
            recalcIndexFwdSim();
        }
    }

    function nudgeIndexFwdRate(deltaBp) {
        const base = state.simDefaults.rate;
        if (!isNum(base)) return;
        const rateInput = document.getElementById('idxFwdRateInput');
        if (rateInput) {
            rateInput.value = Math.max(0.1, base + deltaBp).toFixed(2);
            recalcIndexFwdSim();
        }
    }

    function recalcIndexFwdSim() {
        const d = state.activeDetail;
        const resEl = document.getElementById('idxFwdResults');
        if (!d || !resEl) return;

        const curPrice = d.latest ? d.latest.price : null;
        const epsVal = parseFloat(document.getElementById('idxFwdEpsInput')?.value);
        const rateVal = parseFloat(document.getElementById('idxFwdRateInput')?.value);

        if (!isPos(curPrice) || !isPos(epsVal)) {
            resEl.innerHTML = '<p style="color:#94a3b8;font-size:0.84rem;margin:0;">양수(+)의 예상 EPS를 입력하면 목표지수가 즉시 계산됩니다.</p>';
            return;
        }

        // 현재 선택 구간(줌 포함) 기준 PER / ERP 통계 산출
        const activeSl = state.activeRange
            ? sliceSeriesByDateRange(d.series, state.activeRange.startDate, state.activeRange.endDate, state.activeRange.months, state.activeRange.isFull)
            : sliceSeriesByMonths(d.series, state.globalMonths);

        const perSt = calcMetricStats(activeSl.slice, 'PER');
        const erpSt = calcMetricStats(activeSl.slice, 'ERP');

        const fwdPer = curPrice / epsVal;
        const fwdEy = 100 / fwdPer;
        const fwdErp = isNum(rateVal) ? (fwdEy - rateVal) : null;

        let fwdPerPct = null;
        if (perSt && perSt.sortedVals.length > 0) {
            const le = perSt.sortedVals.filter(v => v <= fwdPer).length;
            fwdPerPct = (le / perSt.sortedVals.length) * 100;
        }

        let fwdErpOvervalPct = null;
        if (erpSt && isNum(fwdErp) && erpSt.sortedVals.length > 0) {
            const le = erpSt.sortedVals.filter(v => v <= fwdErp).length;
            fwdErpOvervalPct = 100 - (le / erpSt.sortedVals.length) * 100;
        }

        const pLabel = formatPeriodLabel(activeSl.months, activeSl.isFull);
        const fmtUpsideCell = (targetPt) => {
            if (!isPos(targetPt)) return '<td>-</td><td>-</td>';
            const up = (targetPt / curPrice - 1) * 100;
            const cls = up >= 0 ? 'idx-upside-pos' : 'idx-upside-neg';
            return `<td>${fmtIndexPt(targetPt)} pt</td><td class="${cls}">${fmtPctSigned(up)}</td>`;
        };

        // PER 기준 목표지수
        const perLow = perSt && isPos(perSt.p10) ? epsVal * perSt.p10 : null;
        const perMed = perSt && isPos(perSt.median) ? epsVal * perSt.median : null;
        const perHigh = perSt && isPos(perSt.p90) ? epsVal * perSt.p90 : null;

        // 금리 반영 ERP 기준 목표지수 (역방향: 상위10% ERP = 저평가 목표, 하위10% ERP = 고평가 목표)
        const erpTarget = (erpBandVal) => {
            if (!isNum(erpBandVal) || !isNum(rateVal)) return null;
            const reqY = rateVal + erpBandVal;
            return reqY > 0.5 ? epsVal * (100 / reqY) : null;
        };
        const erpLowIdx = erpSt ? erpTarget(erpSt.p90) : null;
        const erpMedIdx = erpSt ? erpTarget(erpSt.median) : null;
        const erpHighIdx = erpSt ? erpTarget(erpSt.p10) : null;

        resEl.innerHTML = `
            <div class="idx-fwd-kpi-row">
                <div class="idx-fwd-kpi-card">
                    <span class="idx-fwd-kpi-label">시뮬레이션 선행 PER</span>
                    <span class="idx-fwd-kpi-val" style="color:#38bdf8;">${fwdPer.toFixed(2)}배</span>
                    <span class="idx-fwd-kpi-sub">${pLabel} 백분위 ${isNum(fwdPerPct) ? fwdPerPct.toFixed(0) + '%' : '-'} (중앙 ${perSt ? perSt.median.toFixed(2) + '배' : '-'})</span>
                </div>
                <div class="idx-fwd-kpi-card">
                    <span class="idx-fwd-kpi-label">선행 이익수익률 (1/PER)</span>
                    <span class="idx-fwd-kpi-val">${fwdEy.toFixed(2)}%</span>
                    <span class="idx-fwd-kpi-sub">현재 지수 ${fmtIndexPt(curPrice)} pt 기준</span>
                </div>
                <div class="idx-fwd-kpi-card">
                    <span class="idx-fwd-kpi-label">선행 일드갭 (ERP)</span>
                    <span class="idx-fwd-kpi-val" style="color:${isNum(fwdErp) && fwdErp >= 0 ? '#4ade80' : '#f87171'};">${isNum(fwdErp) ? fmtUnit(fwdErp, '%p') : '-'}</span>
                    <span class="idx-fwd-kpi-sub">${isNum(fwdErpOvervalPct) ? `고평가 백분위 ${fwdErpOvervalPct.toFixed(0)}% (중앙 ${erpSt ? fmtUnit(erpSt.median, '%p') : '-'})` : '금리 입력 필요'}</span>
                </div>
            </div>
            <table class="idx-fwd-table">
                <thead>
                    <tr>
                        <th>밸류에이션 기준 (${pLabel})</th>
                        <th>저평가(하단) 목표지수</th>
                        <th>현재 대비</th>
                        <th>적정(중앙값) 목표지수</th>
                        <th>현재 대비</th>
                        <th>고평가(상단) 목표지수</th>
                        <th>현재 대비</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>PER 밴드 (${perSt ? `${perSt.p10} / ${perSt.median} / ${perSt.p90}배` : '-'})</td>
                        ${fmtUpsideCell(perLow)}
                        ${fmtUpsideCell(perMed)}
                        ${fmtUpsideCell(perHigh)}
                    </tr>
                    <tr>
                        <td>금리반영 일드갭 (${erpSt ? `${fmtUnit(erpSt.p90, '%p')} / ${fmtUnit(erpSt.median, '%p')} / ${fmtUnit(erpSt.p10, '%p')}` : '-'})</td>
                        ${fmtUpsideCell(erpLowIdx)}
                        ${fmtUpsideCell(erpMedIdx)}
                        ${fmtUpsideCell(erpHighIdx)}
                    </tr>
                </tbody>
            </table>`;
    }

    // ---------------------------------------------------------------------
    // 10. ECharts 밸류에이션 밴드 차트 렌더링 & 기간 연동 줌
    // ---------------------------------------------------------------------
    function disposeIndexCharts() {
        Object.values(state.chartInstances).forEach(ch => {
            if (ch && !ch.isDisposed()) ch.dispose();
        });
        state.chartInstances = {};
    }

    function renderIndexBandCharts() {
        const d = state.activeDetail;
        const grid = document.getElementById('idxChartsGrid');
        if (!d || !grid) return;

        disposeIndexCharts();
        const charts = d.meta.charts || [];
        const src = d.source_info || {};

        grid.innerHTML = charts.map((mk, idx) => {
            const mMeta = IDX_METRIC_META[mk];
            const fullStats = calcMetricStats(d.series, mk);
            if (!fullStats) {
                return `
                    <div class="band-card" id="idxBandCard_${mk}">
                        <div class="band-toolbar" style="display:flex;">
                            <div class="band-toolbar-info">
                                <span class="band-toolbar-title">${idx + 1}. ${mMeta.title} [${d.meta.name}]</span>
                            </div>
                        </div>
                        <div class="idx-placeholder-card">
                            <h4>${mMeta.short} 시계열 데이터 대기 중</h4>
                            <p style="margin:0;max-width:480px;font-size:0.86rem;">
                                ${src.is_fallback
                                    ? '현재 공개 소스 폴백 모드입니다. 로컬 <code>.env</code> 파일에 <code>KRX_ID</code>와 <code>KRX_PW</code>를 등록한 뒤 <strong>데이터 최신화</strong>를 누르면 KRX 공식 일별 PBR·배당수익률 밴드가 즉시 표시됩니다.'
                                    : '해당 지수는 이 지표의 무료 장기 시계열이 제공되지 않습니다.'}
                            </p>
                        </div>
                    </div>`;
            }

            const presetBtnsHtml = IDX_PRESET_PERIODS.map(pm => {
                const pVal = pm === 'all' ? "'all'" : pm;
                const pTxt = pm === 'all' ? '전체' : `${pm / 12}년`;
                const act = String(state.chartMonths[mk]) === String(pm) ? 'active' : '';
                return `<button type="button" class="btn-period ${act}" data-months="${pm}" onclick="setIndexBandPeriod('${mk}', ${pVal})">${pTxt}</button>`;
            }).join('');

            const syncCheckboxHtml = idx === 0
                ? `<label class="sync-checkbox-label">
                       <input type="checkbox" id="idxSyncBandCheckbox" ${state.syncBands ? 'checked' : ''} onchange="toggleIndexSyncBands(this.checked)">
                       <span>밸류에이션 차트 기간 연동</span>
                   </label>`
                : '';

            return `
                <div class="band-card" id="idxBandCard_${mk}">
                    <div class="band-toolbar" style="display:flex;">
                        <div class="band-toolbar-info">
                            <span class="band-toolbar-title">${idx + 1}. ${mMeta.title} [${d.meta.name}]</span>
                            <span class="period-badge" id="idxPeriodBadge_${mk}">조회기간: -</span>
                            <span class="band-align-badge" id="idxAlignBadge_${mk}"></span>
                            <button type="button" class="btn-val-help" onclick="showIndexHelpModal('${mk}')" title="${mMeta.title} 해석 가이드">?</button>
                        </div>
                        <div class="band-toolbar-controls">
                            <div class="preset-btn-group" id="idxPresetBtns_${mk}">${presetBtnsHtml}</div>
                            <div class="custom-period-group">
                                <input type="number" id="idxMonthsInput_${mk}" class="input-period-months" placeholder="개월" min="3" max="480" onkeypress="if(event.key==='Enter') applyIndexCustomMonths('${mk}')">
                                <span class="unit-label">개월</span>
                                <button type="button" class="btn-period-apply" onclick="applyIndexCustomMonths('${mk}')">적용</button>
                            </div>
                            ${syncCheckboxHtml}
                        </div>
                    </div>
                    <div class="chart-box" id="idxChartBox_${mk}"></div>
                </div>`;
        }).join('');

        // ECharts 인스턴스 생성 및 초기 10년(또는 선택 기간) 바인딩
        charts.forEach(mk => {
            const dom = document.getElementById(`idxChartBox_${mk}`);
            if (!dom) return;
            const inst = echarts.init(dom, 'dark');
            state.chartInstances[mk] = inst;
            initSingleIndexBandChart(mk);
        });

        // 초기 기간으로 dataZoom & 밴드 통계 동기화
        const firstActiveMk = charts.find(mk => state.chartInstances[mk]);
        if (firstActiveMk) {
            setIndexBandPeriod(firstActiveMk, state.globalMonths, true);
        }
    }

    function buildSingleBandOption(mk, series, stats, startPct, endPct) {
        const d = state.activeDetail;
        const mMeta = IDX_METRIC_META[mk];
        const unit = mMeta.unit;
        const xAxisData = series.map(row => row.date);
        const curPrice = d.latest && isNum(d.latest.price) ? fmtIndexPt(d.latest.price) : '-';

        // 극단 스파이크(예: 2000년 닷컴버블 나스닥 PER 150+)로 차트 납작해짐 방지
        const metricAxisOpt = {
            type: 'value',
            name: `${mMeta.short}(${unit})`,
            scale: true,
            axisLabel: { color: '#94a3b8' },
            splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.45)' } }
        };
        if (mMeta.positiveOnly && stats && stats.p90 > 0 && stats.max > stats.p90 * 2.5 && stats.max > 80) {
            metricAxisOpt.max = Math.ceil(stats.p90 * 1.45);
        }

        const valFmt = (v) => fmtUnit(v, unit);
        const ptFmt = (v) => isNum(v) ? `${fmtIndexPt(v)} pt` : '-';

        const dotNames = [
            '역사적 최고점 환산지수',
            '상위 10% 환산지수',
            '중앙값 환산지수',
            '하위 10% 환산지수',
            '역사적 최저점 환산지수'
        ];

        const makeConstSeries = (name, val, color, dashed, width = 1.5) => ({
            name,
            type: 'line',
            data: series.map(() => val),
            lineStyle: { type: dashed ? 'dashed' : 'solid', color, width },
            itemStyle: { color },
            symbol: 'none',
            tooltip: { valueFormatter: valFmt }
        });

        const makeImpliedSeries = (name, bandVal, color) => ({
            name,
            type: 'line',
            yAxisIndex: 2,
            data: series.map(row => calcImpliedIndexJS(mk, row, bandVal)),
            lineStyle: { opacity: 0 },
            itemStyle: { color },
            symbol: 'none',
            showSymbol: false,
            emphasis: { disabled: true },
            tooltip: { valueFormatter: ptFmt }
        });

        // 역방향 지표(DY·ERP·ECY)는 상위 10%가 파랑(매수 저평가), 하위 10%가 빨강(고평가)
        const cMax = mMeta.invert ? '#1890ff' : '#ff4d4f';
        const cP90 = mMeta.invert ? '#91caff' : '#ffa39e';
        const cMed = '#e6a23c';
        const cP10 = mMeta.invert ? '#ffa39e' : '#91caff';
        const cMin = mMeta.invert ? '#ff4d4f' : '#1890ff';

        return {
            backgroundColor: 'transparent',
            title: {
                text: `${mMeta.title} [${d.meta.name}] (현재 지수: ${curPrice} pt)`,
                left: 'center',
                top: 2,
                textStyle: { color: '#f8fafc', fontSize: 13.5, fontWeight: 700 }
            },
            tooltip: {
                trigger: 'axis',
                backgroundColor: 'rgba(15, 23, 42, 0.96)',
                borderColor: '#475569',
                textStyle: { color: '#f8fafc', fontSize: 12 },
                axisPointer: { type: 'cross', label: { backgroundColor: '#334155' } }
            },
            legend: [
                {
                    top: 28,
                    left: 'center',
                    itemWidth: 20,
                    itemHeight: 10,
                    itemGap: 12,
                    textStyle: { color: '#e2e8f0', fontSize: 11.5 },
                    data: [
                        { name: '역사적 최고점', icon: LEGEND_ICON_DASHED },
                        { name: '상위 10%', icon: LEGEND_ICON_DASHED },
                        { name: '중앙값', icon: LEGEND_ICON_THICK },
                        { name: '하위 10%', icon: LEGEND_ICON_DASHED },
                        { name: '역사적 최저점', icon: LEGEND_ICON_DASHED },
                        { name: mMeta.short, icon: LEGEND_ICON_SOLID },
                        { name: '지수', icon: LEGEND_ICON_SOLID }
                    ]
                },
                {
                    top: 52,
                    left: 'center',
                    itemWidth: 9,
                    itemHeight: 9,
                    itemGap: 12,
                    backgroundColor: 'rgba(15, 23, 42, 0.45)',
                    borderColor: '#334155',
                    borderWidth: 1,
                    borderRadius: 6,
                    padding: [3, 10],
                    textStyle: { color: '#cbd5e1', fontSize: 11 },
                    data: dotNames.map(name => ({ name, icon: 'circle' }))
                }
            ],
            grid: { left: '3%', right: '4%', top: 102, bottom: '15%', containLabel: true },
            dataZoom: [
                { type: 'inside', start: startPct, end: endPct },
                {
                    type: 'slider',
                    start: startPct,
                    end: endPct,
                    height: 22,
                    bottom: 8,
                    borderColor: '#334155',
                    fillerColor: 'rgba(56, 189, 248, 0.18)',
                    textStyle: { color: '#94a3b8' }
                }
            ],
            xAxis: {
                type: 'category',
                data: xAxisData,
                axisLabel: { color: '#94a3b8' }
            },
            yAxis: [
                metricAxisOpt,
                {
                    type: 'value',
                    name: '지수(pt)',
                    scale: true,
                    splitLine: { show: false },
                    axisLabel: { color: '#86efac', formatter: v => fmtIndexPt(v) }
                },
                { type: 'value', show: false, axisPointer: { show: false } }
            ],
            series: [
                makeConstSeries('역사적 최고점', stats ? stats.max : null, cMax, true, 1.4),
                makeConstSeries('상위 10%', stats ? stats.p90 : null, cP90, true, 1.5),
                makeConstSeries('중앙값', stats ? stats.median : null, cMed, false, 3.5),
                makeConstSeries('하위 10%', stats ? stats.p10 : null, cP10, true, 1.5),
                makeConstSeries('역사적 최저점', stats ? stats.min : null, cMin, true, 1.4),
                {
                    name: mMeta.short,
                    type: 'line',
                    data: series.map(row => r2(row[mk])),
                    lineStyle: { color: '#ffffff', width: 2 },
                    itemStyle: { color: '#ffffff' },
                    areaStyle: { opacity: 0.08, color: '#38bdf8' },
                    symbol: 'none',
                    smooth: true,
                    tooltip: { valueFormatter: valFmt }
                },
                {
                    name: '지수',
                    type: 'line',
                    yAxisIndex: 1,
                    data: series.map(row => r2(row.price)),
                    lineStyle: { color: '#00ff66', width: 2 },
                    itemStyle: { color: '#00ff66' },
                    symbol: 'none',
                    smooth: true,
                    tooltip: { valueFormatter: ptFmt }
                },
                makeImpliedSeries('역사적 최고점 환산지수', stats ? stats.max : null, cMax),
                makeImpliedSeries('상위 10% 환산지수', stats ? stats.p90 : null, cP90),
                makeImpliedSeries('중앙값 환산지수', stats ? stats.median : null, cMed),
                makeImpliedSeries('하위 10% 환산지수', stats ? stats.p10 : null, cP10),
                makeImpliedSeries('역사적 최저점 환산지수', stats ? stats.min : null, cMin)
            ]
        };
    }

    function initSingleIndexBandChart(mk) {
        const d = state.activeDetail;
        const inst = state.chartInstances[mk];
        if (!d || !inst) return;

        const stats = calcMetricStats(d.series, mk);
        inst.setOption(buildSingleBandOption(mk, d.series, stats, 0, 100), true);

        // dataZoom 이벤트: 동적 분위수 재계산 + 연동 동기화
        inst.on('datazoom', () => {
            if (state.isSyncingZoom) return;
            const opt = inst.getOption();
            const dz = (opt.dataZoom || [])[0];
            if (!dz) return;
            const sPct = isNum(dz.start) ? dz.start : 0;
            const ePct = isNum(dz.end) ? dz.end : 100;
            applyZoomRange(mk, sPct, ePct, state.syncBands);
        });
    }

    function applyZoomRange(sourceMk, startPct, endPct, syncAll, monthsOverride = null) {
        const d = state.activeDetail;
        if (!d || !d.series || d.series.length === 0) return;

        const n = d.series.length;
        const sIdx = Math.max(0, Math.min(n - 1, Math.floor((startPct / 100) * (n - 1))));
        const eIdx = Math.max(sIdx, Math.min(n - 1, Math.ceil((endPct / 100) * (n - 1))));
        const sliced = d.series.slice(sIdx, eIdx + 1);
        if (sliced.length < 3) return;

        const isFull = (startPct <= 0.5 && endPct >= 99.5);
        const effMonths = monthsOverride != null
            ? monthsOverride
            : Math.max(1, Math.round((new Date(sliced[sliced.length - 1].date) - new Date(sliced[0].date)) / (1000 * 60 * 60 * 24 * 30.4375)));

        const targets = syncAll ? Object.keys(state.chartInstances) : [sourceMk];
        state.isSyncingZoom = true;
        try {
            targets.forEach(mk => {
                const inst = state.chartInstances[mk];
                if (!inst || inst.isDisposed()) return;
                const st = calcMetricStats(sliced, mk);
                const mMeta = IDX_METRIC_META[mk];

                // 5개 수평선 + 5개 환산지수 + dataZoom 범위만 빠르게 업데이트
                const seriesUpdate = [
                    { name: '역사적 최고점', data: d.series.map(() => st ? st.max : null) },
                    { name: '상위 10%', data: d.series.map(() => st ? st.p90 : null) },
                    { name: '중앙값', data: d.series.map(() => st ? st.median : null) },
                    { name: '하위 10%', data: d.series.map(() => st ? st.p10 : null) },
                    { name: '역사적 최저점', data: d.series.map(() => st ? st.min : null) },
                    { name: '역사적 최고점 환산지수', data: d.series.map(row => calcImpliedIndexJS(mk, row, st ? st.max : null)) },
                    { name: '상위 10% 환산지수', data: d.series.map(row => calcImpliedIndexJS(mk, row, st ? st.p90 : null)) },
                    { name: '중앙값 환산지수', data: d.series.map(row => calcImpliedIndexJS(mk, row, st ? st.median : null)) },
                    { name: '하위 10% 환산지수', data: d.series.map(row => calcImpliedIndexJS(mk, row, st ? st.p10 : null)) },
                    { name: '역사적 최저점 환산지수', data: d.series.map(row => calcImpliedIndexJS(mk, row, st ? st.min : null)) }
                ];

                const yAxisPatch = [{ max: null }];
                if (mMeta.positiveOnly && st && st.p90 > 0 && st.max > st.p90 * 2.5 && st.max > 80) {
                    yAxisPatch[0].max = Math.ceil(st.p90 * 1.45);
                }

                inst.setOption({
                    yAxis: yAxisPatch,
                    dataZoom: [
                        { start: startPct, end: endPct },
                        { start: startPct, end: endPct }
                    ],
                    series: seriesUpdate
                });

                const badge = document.getElementById(`idxPeriodBadge_${mk}`);
                if (badge) {
                    badge.textContent = `조회기간: ${isFull ? '전체' : formatPeriodLabel(effMonths, false)} (${sliced[0].date} ~ ${sliced[sliced.length - 1].date})`;
                }

                // 프리셋 버튼 active 표시 동기화
                const presetWrap = document.getElementById(`idxPresetBtns_${mk}`);
                if (presetWrap) {
                    const activeKey = isFull ? 'all' : (monthsOverride != null ? String(monthsOverride) : '');
                    presetWrap.querySelectorAll('.btn-period').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.months === activeKey);
                    });
                }
            });
        } finally {
            state.isSyncingZoom = false;
        }

        state.activeRange = {
            startDate: sliced[0].date,
            endDate: sliced[sliced.length - 1].date,
            months: isFull ? 'all' : effMonths,
            isFull
        };
        renderIndexAlignPanel();
        recalcIndexFwdSim();
    }

    function setIndexBandPeriod(mk, months, forceSync = false) {
        const d = state.activeDetail;
        if (!d || !d.series || d.series.length === 0) return;

        const n = d.series.length;
        let startPct = 0;
        let isFull = false;
        let mOverride = null;

        if (months === 'all' || !months || Number(months) <= 0) {
            startPct = 0;
            isFull = true;
            mOverride = 'all';
        } else {
            const m = parseInt(months, 10);
            mOverride = m;
            const endDt = new Date(d.series[n - 1].date);
            const target = new Date(endDt);
            target.setMonth(target.getMonth() - m);
            const idx = d.series.findIndex(row => new Date(row.date) >= target);
            if (idx <= 0) {
                startPct = 0;
                isFull = true;
            } else {
                startPct = (idx / (n - 1)) * 100;
            }
        }

        applyZoomRange(mk, startPct, 100, forceSync || state.syncBands, isFull ? 'all' : mOverride);
    }

    function applyIndexCustomMonths(mk) {
        const inp = document.getElementById(`idxMonthsInput_${mk}`);
        if (!inp) return;
        const v = parseInt(inp.value, 10);
        if (!isPos(v)) {
            alert('1 이상의 개월 수를 입력해 주세요.');
            return;
        }
        setIndexBandPeriod(mk, v);
    }

    function toggleIndexSyncBands(checked) {
        state.syncBands = !!checked;
    }

    // ---------------------------------------------------------------------
    // 11. 도움말 모달 연동 (기존 #chartInfoModal 재사용)
    // ---------------------------------------------------------------------
    function showIndexHelpModal(topic) {
        const info = IDX_METRIC_META[topic] || IDX_EXTRA_HELP[topic];
        if (!info) return;
        const tEl = document.getElementById('chartModalTitle');
        const pEl = document.getElementById('chartModalPurpose');
        const aEl = document.getElementById('chartModalAction');
        const modal = document.getElementById('chartInfoModal');
        if (tEl) tEl.textContent = info.title;
        if (pEl) pEl.textContent = info.purpose;
        if (aEl) aEl.textContent = info.action;
        if (modal) modal.classList.add('show');
    }

    // ---------------------------------------------------------------------
    // 12. 전역 바인딩 & URL 쿼리 자동 진입 (?mode=index&index=sp500&months=120)
    // ---------------------------------------------------------------------
    window.switchAppMode = switchAppMode;
    window.setGlobalIndexPeriod = setGlobalIndexPeriod;
    window.refreshAllIndices = refreshAllIndices;
    window.selectIndex = selectIndex;
    window.setIndexAlignMode = setIndexAlignMode;
    window.onClickIndexAlignPreset = onClickIndexAlignPreset;
    window.scrollToIndexBandCard = scrollToIndexBandCard;
    window.resetIndexFwdSim = resetIndexFwdSim;
    window.nudgeIndexFwdEps = nudgeIndexFwdEps;
    window.nudgeIndexFwdRate = nudgeIndexFwdRate;
    window.recalcIndexFwdSim = recalcIndexFwdSim;
    window.setIndexBandPeriod = setIndexBandPeriod;
    window.applyIndexCustomMonths = applyIndexCustomMonths;
    window.toggleIndexSyncBands = toggleIndexSyncBands;
    window.showIndexHelpModal = showIndexHelpModal;
    window.__indexValState = state;

    document.addEventListener('DOMContentLoaded', () => {
        const params = new URLSearchParams(window.location.search);
        const mode = params.get('mode');
        const idxKey = params.get('index');
        const months = params.get('months');
        if (idxKey) state.selectedIndexKey = idxKey;
        if (months) {
            state.globalMonths = months === 'all' ? 'all' : (parseInt(months, 10) || 120);
            document.querySelectorAll('#idxGlobalPeriodBtns .btn-period').forEach(btn => {
                btn.classList.toggle('active', String(state.globalMonths) === String(btn.dataset.months));
            });
        }
        if (mode === 'index') {
            switchAppMode('index');
        }
    });
})();
