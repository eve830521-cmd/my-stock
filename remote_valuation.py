"""
My Stock 원격(Remote Control) 밸류에이션 조회 도구
=================================================
PC에서 평소처럼 쓰는 My Stock(app.py, 포트 8000)을 그대로 활용하여,
외부(Antigravity Remote Control)에서 명령했을 때
  1) 밸류에이션 탭을 '오늘 기준'으로 캡처(PNG)하고
  2) 특정 기간(예: 12/36/60개월) PER·PBR·배당수익률 밴드 세부지표
     (중간값, 상위/하위 10%, 환산주가)를 표(Markdown)로 출력합니다.

계산 로직은 static/chart_render.js 와 동일하게 이식했습니다.
  - 분위수: pandas linear quantile (= calcLinearQuantile)
  - 환산주가: PER×정상화EPS, PBR×BPS, 수정DPS÷(배당수익률/100)  (최신 주봉 행 기준)
  - 밴드 적합도: 0.55×R²_band + 0.45×평균회귀 → 0~100점 (= evaluateValuationAlignment 'fit')

사용 예:
  python remote_valuation.py 삼성전자                         # 캡처 + 요약표 (기본 12/36/60개월)
  python remote_valuation.py 삼성전자 --no-capture            # 숫자 표만 (가장 가벼움)
  python remote_valuation.py 삼성전자 --months 12 36 60 --metric PBR
  python remote_valuation.py 005930 --refresh                 # DART/주가 강제 최신화
  python remote_valuation.py 삼성전자 --capture-period 36     # 36개월 확대 상태로 캡처
  python remote_valuation.py 삼성전자 --out-dir <폴더>        # 결과 저장 위치 지정
"""
import argparse
import math
import os
import subprocess
import sys
import time
from datetime import datetime

import numpy as np
import pandas as pd
import requests

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE = "http://localhost:8000"
DEFAULT_OUT = os.path.join(ROOT, "remote_reports")
VAL_ALIGN_MIN_DY = 1.5
PRESET_PERIODS = [6, 12, 24, 36, 60, "all"]
METRICS = {
    "PER": {"col": "PER", "label": "PER", "unit": "배"},
    "PBR": {"col": "PBR", "label": "PBR", "unit": "배"},
    "DY": {"col": "배당수익률", "label": "배당수익률", "unit": "%"},
}


# ---------------------------------------------------------------------------
# 1. 서버 확인/자동 실행
# ---------------------------------------------------------------------------
def server_alive() -> bool:
    try:
        return requests.get(BASE + "/", timeout=2).status_code == 200
    except Exception:
        return False


def ensure_server() -> str:
    if server_alive():
        return "이미 실행 중"
    flags = 0
    if os.name == "nt":
        flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        stdin=subprocess.DEVNULL,
        creationflags=flags,
        close_fds=True,
    )
    for _ in range(60):
        time.sleep(0.5)
        if server_alive():
            return "새로 실행함"
    raise RuntimeError("My Stock 서버(포트 8000)를 시작하지 못했습니다.")


def fetch_company(corp: str, refresh: bool) -> dict:
    params = {
        "corp_name": corp,
        "start_year": 2016,
        "end_year": datetime.now().year,
        "refresh": str(refresh).lower(),
    }
    res = requests.get(BASE + "/search", params=params, timeout=1200)
    if res.status_code != 200:
        try:
            detail = res.json().get("detail")
        except Exception:
            detail = res.text[:300]
        raise RuntimeError(f"조회 실패({res.status_code}): {detail}")
    return res.json()


# ---------------------------------------------------------------------------
# 2. chart_render.js 이식 계산
# ---------------------------------------------------------------------------
def _num(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def _pos(v):
    f = _num(v)
    return f if (f is not None and f > 0) else None


def band_stats(series: pd.Series):
    vals = pd.Series([_pos(v) for v in series], dtype="float64").dropna()
    if vals.empty:
        return None
    return {
        "count": int(vals.size),
        "min": float(vals.min()),
        "p10": float(vals.quantile(0.1)),
        "median": float(vals.quantile(0.5)),
        "p90": float(vals.quantile(0.9)),
        "max": float(vals.max()),
        "values": vals,
    }


def converted_price(key: str, row: pd.Series, band_val):
    band_val = _pos(band_val)
    if band_val is None:
        return None
    if key == "PER":
        base = _pos(row.get("정상화EPS"))
        raw = band_val * base if base else None
    elif key == "PBR":
        base = _pos(row.get("BPS"))
        raw = band_val * base if base else None
    else:
        base = _pos(row.get("수정DPS"))
        raw = base / (band_val / 100.0) if base else None
    if raw is None or not math.isfinite(raw) or raw <= 0:
        return None
    r = int(round(raw))
    return r if r > 0 else None


def _pearson(xs, ys):
    pairs = [(x, y) for x, y in zip(xs, ys) if _num(x) is not None and _num(y) is not None]
    if len(pairs) < 3:
        return None
    a = np.array(pairs, dtype=float)
    dx = a[:, 0] - a[:, 0].mean()
    dy = a[:, 1] - a[:, 1].mean()
    den = math.sqrt((dx * dx).sum() * (dy * dy).sum())
    if den <= 0:
        return None
    return max(-1.0, min(1.0, float((dx * dy).sum() / den)))


def _band_r2(prices, mults):
    lp, lm = [], []
    for p, m in zip(prices, mults):
        p, m = _pos(p), _pos(m)
        if p and m:
            lp.append(math.log(p))
            lm.append(math.log(m))
    if len(lp) < 6:
        return None
    vp, vm = float(np.var(lp)), float(np.var(lm))
    if vp < 1e-12:
        return None
    return 1.0 - vm / vp


def _band_reversion(prices, mults, invert=False):
    n = len(prices)
    h = 4 if n <= 32 else (8 if n <= 60 else 13)
    if n < h + 6:
        return None
    xs, ys = [], []
    for i in range(n - h):
        p0, p1, m = _pos(prices[i]), _pos(prices[i + h]), _pos(mults[i])
        if p0 and p1 and m:
            xs.append(math.log(m))
            ys.append(math.log(p1 / p0))
    if len(xs) < 6:
        return None
    r = _pearson(xs, ys)
    if r is None:
        return None
    return r if invert else -r


def fit_score(prices, mults, invert=False):
    r2 = _band_r2(prices, mults)
    rev = _band_reversion(prices, mults, invert)
    if r2 is None or rev is None:
        return None
    raw = 0.55 * max(-1.0, min(1.0, r2)) + 0.45 * rev
    return round((raw + 1.0) * 50.0, 1)


def grade(score):
    if score is None:
        return "산출불가"
    if score >= 70:
        return "강한 적합"
    if score >= 55:
        return "양호 동조"
    if score >= 50:
        return "약한 동조"
    return "밴드 이탈/추세"


def slice_months(df: pd.DataFrame, months):
    end = df["date"].iloc[-1]
    total = max(1, round((end - df["date"].iloc[0]).days / 30.4375))
    if months == "all" or int(months) >= total:
        return df, total, True
    start = end - pd.DateOffset(months=int(months))
    sliced = df[df["date"] >= start]
    if sliced.empty:
        sliced = df
    return sliced, int(months), False


# ---------------------------------------------------------------------------
# 3. 리포트 생성
# ---------------------------------------------------------------------------
def fmt_won(v):
    return "-" if v is None else f"{v:,}원"


def fmt_x(v, unit):
    if v is None:
        return "-"
    return f"{v:.2f}{unit}"


def fmt_pct(v):
    return "-" if v is None else f"{v:+.1f}%"


def build_report(data: dict, months_list, metric_keys, full: bool):
    df = pd.DataFrame(data.get("band_data") or [])
    if df.empty:
        raise RuntimeError("주봉 밸류에이션 밴드 데이터(band_data)가 없습니다.")
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").reset_index(drop=True)
    last = df.iloc[-1]
    price = _pos(last.get("price"))

    lines = []
    name = data.get("display_name") or data.get("corp_name")
    lines.append(f"## {name} 밸류에이션 요약 (기준 주봉: {last['date'].date()})")
    lines.append("")
    lines.append("| 현재가 | PER | PBR | 배당수익률 | 정상화EPS | BPS | 수정DPS | Swing |")
    lines.append("|---|---|---|---|---|---|---|---|")
    swing = last.get("Swing_Grade")
    swing_s = f"{swing} ({_num(last.get('Swing_Score')) or 0:.0f}점)" if isinstance(swing, str) else "-"
    lines.append(
        f"| {fmt_won(int(price) if price else None)} | {fmt_x(_num(last.get('PER')), '배')} | "
        f"{fmt_x(_num(last.get('PBR')), '배')} | {fmt_x(_num(last.get('배당수익률')), '%')} | "
        f"{fmt_won(int(round(_num(last.get('정상화EPS')) or 0)) or None)} | "
        f"{fmt_won(int(round(_num(last.get('BPS')) or 0)) or None)} | "
        f"{fmt_won(int(round(_num(last.get('수정DPS')) or 0)) or None)} | {swing_s} |"
    )
    lines.append("")

    # --- 기간별 주지표 적합도 (6/12/24/36/60/전체) ---
    lines.append("### 기간별 주가 설명력이 가장 높은 밴드 (밴드 적합도, 0~100)")
    lines.append("")
    lines.append("| 기간 | 1위 지표 | PER | PBR | 배당수익률 |")
    lines.append("|---|---|---|---|---|")
    for m in PRESET_PERIODS:
        s, eff, is_full = slice_months(df, m)
        prices = s["price"].tolist()
        scores = {}
        for k, meta in METRICS.items():
            mults = s[meta["col"]].tolist()
            sc = fit_score(prices, mults, invert=(k == "DY"))
            if k == "DY":
                dys = [v for v in (_pos(x) for x in mults) if v]
                med = float(np.median(dys)) if len(dys) >= 5 else None
                if med is None or med < VAL_ALIGN_MIN_DY:
                    scores[k] = (sc, False)
                    continue
            scores[k] = (sc, True)
        ranked = sorted(
            [(k, v[0]) for k, v in scores.items() if v[1] and v[0] is not None],
            key=lambda t: t[1], reverse=True,
        )
        winner = f"**{METRICS[ranked[0][0]]['label']}** ({grade(ranked[0][1])})" if ranked else "-"
        label = f"전체 {eff}개월" if is_full else f"{eff}개월"

        def cell(k):
            sc, ok = scores[k]
            if sc is None:
                return "-"
            return f"{sc:.1f}" if ok else f"({sc:.1f} 참고)"

        lines.append(f"| {label} | {winner} | {cell('PER')} | {cell('PBR')} | {cell('DY')} |")
    lines.append("")

    # --- 요청 기간 세부지표 ---
    for k in metric_keys:
        meta = METRICS[k]
        unit = meta["unit"]
        lines.append(f"### {meta['label']} 밴드 세부지표 (환산주가 = 최신 주봉 기준)")
        if k == "DY":
            lines.append("> 배당수익률은 역방향: 상위10% 배당률 → 낮은 환산주가(안전마진), 하위10% → 높은 환산주가")
        lines.append("")
        head = "| 기간 | 하위10% | 중간값 | 상위10% | 하위10% 환산주가 | 중간값 환산주가 | 상위10% 환산주가 | 현재가 vs 중간값 환산 | 현재 백분위 |"
        sep = "|---|---|---|---|---|---|---|---|---|"
        if full:
            head = head[:-1] + " 최저 | 최고 | 최저 환산주가 | 최고 환산주가 |"
            sep += "---|---|---|---|"
        lines.append(head)
        lines.append(sep)
        for m in months_list:
            s, eff, is_full = slice_months(df, m)
            st = band_stats(s[meta["col"]])
            period = f"{'전체 ' if is_full else ''}{eff}개월<br>{s['date'].iloc[0].date()}~{s['date'].iloc[-1].date()}"
            if not st:
                lines.append(f"| {period} | - | - | - | - | - | - | - | - |")
                continue
            cp_p10 = converted_price(k, last, st["p10"])
            cp_med = converted_price(k, last, st["median"])
            cp_p90 = converted_price(k, last, st["p90"])
            vs_med = (price / cp_med - 1) * 100 if (price and cp_med) else None
            cur = _pos(last.get(meta["col"]))
            # 백분위: 0%=기간 최저, 100%=기간 최고 (현재 배수 이하인 주봉 비율)
            pos = f"백분위 {(st['values'] <= cur).mean() * 100:.0f}%" if cur else "-"
            row = (
                f"| {period} | {fmt_x(st['p10'], unit)} | {fmt_x(st['median'], unit)} | {fmt_x(st['p90'], unit)} | "
                f"{fmt_won(cp_p10)} | {fmt_won(cp_med)} | {fmt_won(cp_p90)} | {fmt_pct(vs_med)} | {pos} |"
            )
            if full:
                row += (
                    f" {fmt_x(st['min'], unit)} | {fmt_x(st['max'], unit)} | "
                    f"{fmt_won(converted_price(k, last, st['min']))} | {fmt_won(converted_price(k, last, st['max']))} |"
                )
            lines.append(row)
        lines.append("")

    lines.append(f"_생성: {datetime.now():%Y-%m-%d %H:%M} · My Stock 로컬 계산 (chart_render.js 동일 로직)_")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 4. 밸류에이션 탭 캡처 (Headless Edge/Chrome)
# ---------------------------------------------------------------------------
def capture_valuation(corp: str, out_png: str, capture_period):
    from playwright.sync_api import sync_playwright

    errors = []
    with sync_playwright() as p:
        browser = None
        for channel in ("msedge", "chrome"):
            try:
                browser = p.chromium.launch(channel=channel, headless=True)
                break
            except Exception as e:  # noqa: BLE001
                errors.append(f"{channel}: {e}")
        if browser is None:
            raise RuntimeError("헤드리스 브라우저 실행 실패: " + " | ".join(errors))
        page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=1)
        alerts = []
        page.on("dialog", lambda d: (alerts.append(d.message), d.dismiss()))
        page.goto(BASE + "/", wait_until="networkidle", timeout=60000)
        page.evaluate(
            "([c, y]) => searchData(c, 2016, y, false)", [corp, datetime.now().year]
        )
        if alerts:
            browser.close()
            raise RuntimeError("화면 조회 오류: " + alerts[0])
        page.click("button.tablink:has-text('밸류에이션')")
        page.wait_for_timeout(1200)
        if capture_period and capture_period != "all":
            page.evaluate("(m) => setBandPeriod(9, m)", int(capture_period))
            page.wait_for_timeout(1200)
        page.evaluate("() => window.dispatchEvent(new Event('resize'))")
        page.wait_for_timeout(800)
        page.locator("#tab-valuation").screenshot(path=out_png, animations="disabled")
        browser.close()
    return out_png


# ---------------------------------------------------------------------------
def parse_period(v):
    return "all" if str(v).lower() in ("all", "전체") else int(v)


def main():
    ap = argparse.ArgumentParser(description="My Stock 원격 밸류에이션 조회")
    ap.add_argument("corp", help="기업명 또는 종목코드 (예: 삼성전자, 005930)")
    ap.add_argument("--months", nargs="+", default=["12", "36", "60"], help="세부지표 기간(개월) 또는 all")
    ap.add_argument("--metric", nargs="+", default=["PBR", "PER", "DY"], choices=list(METRICS.keys()))
    ap.add_argument("--full", action="store_true", help="최저/최고 및 해당 환산주가까지 표시")
    ap.add_argument("--refresh", action="store_true", help="DART/주가 강제 최신화")
    ap.add_argument("--no-capture", action="store_true", help="이미지 캡처 생략(숫자 표만)")
    ap.add_argument("--capture-period", default="all", help="캡처 시 밴드 기간(6/12/24/36/60/all)")
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    srv = ensure_server()
    data = fetch_company(args.corp, args.refresh)
    corp_name = data.get("corp_name") or args.corp
    stamp = datetime.now().strftime("%Y%m%d")

    report = build_report(
        data,
        [parse_period(m) for m in args.months],
        args.metric,
        args.full,
    )
    md_path = os.path.join(args.out_dir, f"{corp_name}_{stamp}_valuation.md")

    png_path = None
    cap_err = None
    if not args.no_capture:
        png_path = os.path.join(args.out_dir, f"{corp_name}_{stamp}_valuation.png")
        try:
            capture_valuation(corp_name, png_path, parse_period(args.capture_period))
        except Exception as e:  # noqa: BLE001
            cap_err = str(e)
            png_path = None

    with open(md_path, "w", encoding="utf-8") as f:
        f.write(report)

    print(report)
    print("")
    print(f"[server] {srv}")
    print(f"[report] {md_path}")
    if png_path:
        print(f"[capture] {png_path}")
    elif cap_err:
        print(f"[capture-error] {cap_err}")


if __name__ == "__main__":
    main()
