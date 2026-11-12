# 🛠️ My Stock V2 — AI 에이전트(Gemini 4.0 Argon) 마스터 규칙 (`GEMINI.md`)

이 문서는 `E:\antigravity-work\my-stock` 워크스페이스에 적용되는 최상위 규칙입니다.

---

## 1. 프롬프트 캐싱(Prefix Caching, 95% 비용 할인) 정적 스키마 고정 규칙
1. **정적 프리픽스(Static Prefix, 4,096+ 토큰) 최상단 고정**:
   - 반복 호출 시 입력 토큰 비용 95% 할인(`$2.00 ➔ $0.10/1M`)을 적용받기 위해, 시스템 규칙과 DART XBRL/IFRS 계정과목 스키마 정의서([`Calculation_Spec_AI.md`](./Calculation_Spec_AI.md) 및 [`static_cache_prefix.md`](../my-skill/korean-stock-analyzer/static_cache_prefix.md))를 항상 컨텍스트 맨 앞(Prefix)에 고정합니다.
   - 기업명, 조회 시각, 실시간 주가 등 매번 바뀌는 동적 데이터는 반드시 정적 스키마 블록 뒤(Suffix)에 배치합니다.

---

## 2. DART 재무 무결성 및 Argon 4.0 주봉 스윙 알고리즘(`data_processor.py`) 원칙
1. **DART 선행편향(Look-Ahead Bias) 원천 차단**:
   - 분기/연간 실적은 결산월 말일(3/31, 6/30 등)이 아니라 실제 DART 공시 접수일(`rcept_no` 앞 8자리 날짜 및 법정 공시 시한 `ReportDate`) 이후의 주봉 종가에만 매칭합니다.
2. **이중 주식수 체계(Dual Share Count) & 지배주주 귀속 원칙**:
   - 과거 밸류에이션 밴드(`Sheet5(Band)`)는 당시 유통주식수(액면분할/무상증자만 소급 보정)를 사용하고, 현재 S-RIM/DCF 절대 가치평가는 최신 공식 유통주식수(`distb_stock_co`)를 사용합니다.
   - EPS, ROE, PER, 정상화영업이익 산출 시 반드시 **지배주주 귀속 순이익/지분(`지배비율`)**을 적용합니다.
3. **[Argon 4.0 최적 작업 1] 주봉 기술적 지표 + DART 영업이익률 결합 스윙 지표(`Sheet5(Band)`)**:
   - `database.py`에서 주봉(W-FRI) OHLCV를 수집하고, `data_processor.py`에서 **① 주봉 5·20·60·120주선 및 이격도(`Disp5_W`~`Disp120_W`), ② 주봉 MACD(`12,26,9`), ③ 주간 자금강도(`MFI_14W`), ④ 104주 거래량 프로파일(매물분석도 `VP_POC_W` 및 `VP_Dist_pct`), ⑤ DART 영업이익률(`이익률`) 추이를 결합한 `Swing_Score(0~100)` 및 `Swing_Grade(S/A/B/C)`**를 자동 산출하여 `Data.xlsx`의 `Sheet5(Band)`에 저장합니다.

---

## 3. GitHub 커밋 & 푸시 시 `히스토리.md` 동기화 규칙
사용자가 GitHub에 커밋 후 푸시를 요청할 때마다:
1. `e:\antigravity-work\히스토리.md`에 최신 업데이트 내역을 기록합니다.
2. `python e:\antigravity-work\sync_history.py`를 실행하여 5대 워크스페이스의 `히스토리.md`를 일괄 동기화합니다.
3. `히스토리.md`를 포함하여 `git add` ➔ `git commit` ➔ `git push`를 수행합니다.
