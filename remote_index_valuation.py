"""
My Stock 원격(Remote Control) 글로벌 지수 밸류에이션 조회 도구
==============================================================
PC의 My Stock 서버(app.py, 포트 8000)를 활용하여 외부(Antigravity Remote Control 등)에서
  1) 코스피 200 · S&P 500 · 나스닥 100 통합 스코어카드 및 기간별 세부 밴드 지표(Markdown 표)를 출력하고
  2) 글로벌 지수 대시보드 화면을 '오늘 기준'으로 PNG 캡처합니다.

사용 예:
  python remote_index_valuation.py                              # 3대 지수 통합 요약 + 캡처 (기본 12/36/60/120개월)
  python remote_index_valuation.py all --no-capture             # 숫자 표만 출력
  python remote_index_valuation.py sp500 --months 12 60 120 all # S&P 500 상세 + 캡처
  python remote_index_valuation.py kospi200 --refresh           # KRX/FRED 등 강제 최신화
  python remote_index_valuation.py nasdaq100 --capture-period 60
"""

from __future__ import annotations

import argparse
import math
import os
import subprocess
import sys
import time
from datetime import datetime

import pandas as pd
import requests

from index_processor import (
    METRIC_META,
    calc_implied_index,
    calc_metric_band_stats,
    slice_by_months,
)

if getattr(sys.stdout, "encoding", None) and sys.stdout.encoding.lower() != "utf-8":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE = "http://localhost:8000"
DEFAULT_OUT = os.path.join(ROOT, "remote_reports")


def server_alive() -> bool:
    try:
        r = requests.get(BASE + "/api/indices/registry", timeout=2)
        return r.status_code == 200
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


def fetch_summary(months: str, refresh: bool) -> dict:
    r = requests.get(
        BASE + "/api/indices/summary",
        params={"months": str(months), "refresh": str(refresh).lower()},
        timeout=300,
    )
    r.raise_for_status()
    return r.json()


def fetch_detail(index_key: str, months: str, refresh: bool) -> dict:
    r = requests.get(
        f"{BASE}/api/indices/{index_key}",
        params={"months": str(months), "refresh": str(refresh).lower()},
        timeout=300,
    )
    r.raise_for_status()
    return r.json()


def _num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def fmt_pt(v) -> str:
    n = _num(v)
    if n is None:
        return "-"
    return f"{n:,.1f}" if abs(n) >= 1000 else f"{n:,.2f}"


def fmt_u(v, unit: str) -> str:
    n = _num(v)
    if n is None:
        return "-"
    sign = "+" if (unit == "%p" and n > 0) else ""
    return f"{sign}{n:.2f}{unit}"


def fmt_pct(v) -> str:
    n = _num(v)
    return "-" if n is None else f"{n:+.1f}%"


def parse_period(v):
    return "all" if str(v).lower() in ("all", "전체") else int(v)


def build_summary_table(summary: dict) -> str:
    m = summary.get("months", 120)
    m_lbl = "전체(초장기)" if str(m) == "all" else f"{int(m)//12}년({m}개월)" if int(m) % 12 == 0 else f"{m}개월"
    lines = [
        f"## 글로벌 주요 지수 밸류에이션 종합 스코어카드 (기준 윈도우: {m_lbl})",
        "",
        "| 지수 | 기준일 | 현재 지수 | 종합 점수 | 판정 | Trailing PER | Forward PER | PBR | CAPE | 배당수익률 | 10년 금리 | 일드갭(ERP) | 실질 ECY | 데이터 출처 |",
        "|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for item in summary.get("items", []):
        if item.get("status") != "success":
            lines.append(f"| {item.get('index_key')} | - | - | - | 오류 | - | - | - | - | - | - | - | - | {item.get('error')} |")
            continue
        meta = item["meta"]
        L = item["latest"]
        comp = item["composite"]
        sig = comp.get("signal") or {}
        src = item.get("source_info") or {}
        sc = f"{comp['score']:.1f}점" if _num(comp.get("score")) is not None else "-"
        lines.append(
            f"| **{meta['name']}** | {L.get('date') or '-'} | {fmt_pt(L.get('price'))} | {sc} | **{sig.get('grade', '-')}** | "
            f"{fmt_u(L.get('PER'), '배')} | {fmt_u(L.get('FWD_PER'), '배')} | {fmt_u(L.get('PBR'), '배')} | "
            f"{fmt_u(L.get('CAPE'), '배')} | {fmt_u(L.get('DY'), '%')} | {fmt_u(L.get('rate_10y'), '%')} | "
            f"{fmt_u(L.get('ERP'), '%p')} | {fmt_u(L.get('ECY'), '%p')} | {src.get('badge_text', '-')} |"
        )
    lines.append("")
    return "\n".join(lines)


def build_detail_report(detail: dict, months_list: list) -> str:
    meta = detail["meta"]
    L = detail["latest"]
    fwd = detail.get("forward_snapshot") or {}
    comp = detail["composite"]
    sig = comp.get("signal") or {}

    df = pd.DataFrame(detail.get("series") or [])
    if df.empty:
        return f"### {meta['name']}: 시계열 데이터 없음\n"
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").reset_index(drop=True)
    last_row = df.iloc[-1]
    cur_price = _num(L.get("price"))

    lines = [
        f"### {meta['name']} ({meta['english_name']}) 상세 밴드 분석 (기준 주봉: {L.get('date')})",
        f"- **현재 지수**: `{fmt_pt(cur_price)} pt` · **종합 판정**: `{comp.get('score')}점 ({sig.get('grade')})` · **출처**: {detail['source_info'].get('badge_text')}",
    ]
    if _num(fwd.get("forward_pe")) is not None:
        lines.append(
            f"- **Forward 스냅샷 ({fwd.get('source')}, {fwd.get('as_of')})**: "
            f"Forward PER `{fwd['forward_pe']:.2f}배` · Forward EPS `{fmt_pt(fwd.get('forward_eps'))} pt`"
        )
    lines.append("")

    # 방향성 진단 요약
    am = detail.get("align_matrix") or {}
    if am:
        align_keys = meta.get("align_metrics") or meta.get("charts") or []
        header = "| 기간 | 1위 주지표 | " + " | ".join(METRIC_META[k]["short"] for k in align_keys if k in METRIC_META) + " |"
        sep = "|---|---|" + "|".join("---:" for k in align_keys if k in METRIC_META) + "|"
        lines.append("#### 기간별 밴드 주가 방향성 진단 (밴드 적합도, 0~100)")
        lines.append(header)
        lines.append(sep)
        for pk in ("12", "36", "60", "120", "all"):
            if pk not in am:
                continue
            row = am[pk]
            p_lbl = f"전체 {row.get('eff_months')}M" if pk == "all" else f"{int(pk)//12}년({pk}M)"
            wf = row.get("winner_fit")
            w_str = f"**{METRIC_META[wf]['short']}** ({row.get('winner_fit_score'):.1f})" if wf and wf in METRIC_META else "-"
            cells = []
            for k in align_keys:
                if k not in METRIC_META:
                    continue
                m_info = (row.get("metrics") or {}).get(k) or {}
                fs = m_info.get("fit_score")
                if fs is None:
                    cells.append("-")
                elif not m_info.get("eligible", True):
                    cells.append(f"({fs:.1f} 참고)")
                else:
                    cells.append(f"{fs:.1f}")
            lines.append(f"| {p_lbl} | {w_str} | " + " | ".join(cells) + " |")
        lines.append("")

    # 각 지표별 기간 밴드 세부표
    for mk in meta.get("charts", []):
        m_meta = METRIC_META.get(mk)
        if not m_meta:
            continue
        unit = m_meta["unit"]
        # 유효 데이터가 전혀 없으면 스킵 안내
        if calc_metric_band_stats(df, mk) is None:
            continue
        lines.append(f"#### {m_meta['label']} 세부지표 (환산지수 = 최신 주봉 기준)")
        if m_meta["invert"]:
            lines.append("> 역방향 지표: 상위 10%(높은 수치) → 저평가(낮은 환산지수), 하위 10%(낮은 수치) → 고평가(높은 환산지수)")
        lines.append("")
        lines.append("| 기간 | 하위 10% | 중앙값 | 상위 10% | 하위 10% 환산지수 | 중앙값 환산지수 | 상위 10% 환산지수 | 현재 vs 중앙값 환산 | 고평가 백분위 |")
        lines.append("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
        for m in months_list:
            sl, eff, is_full = slice_by_months(df, m)
            st = calc_metric_band_stats(sl, mk)
            p_lbl = f"{'전체 ' if is_full else ''}{eff}M ({sl['date'].iloc[0].strftime('%Y-%m')}~{sl['date'].iloc[-1].strftime('%Y-%m')})"
            if not st:
                lines.append(f"| {p_lbl} | - | - | - | - | - | - | - | - |")
                continue
            cp10 = calc_implied_index(mk, last_row, st["p10"])
            cmed = calc_implied_index(mk, last_row, st["median"])
            cp90 = calc_implied_index(mk, last_row, st["p90"])
            vs_med = ((cur_price / cmed - 1) * 100) if (cur_price and cmed) else None
            ov = f"{st['overval_percentile']:.0f}%" if _num(st.get("overval_percentile")) is not None else "-"
            lines.append(
                f"| {p_lbl} | {fmt_u(st['p10'], unit)} | {fmt_u(st['median'], unit)} | {fmt_u(st['p90'], unit)} | "
                f"{fmt_pt(cp10)} | {fmt_pt(cmed)} | {fmt_pt(cp90)} | {fmt_pct(vs_med)} | {ov} |"
            )
        lines.append("")

    return "\n".join(lines)


def capture_index_dashboard(index_key: str, months: str, out_png: str) -> str:
    from playwright.sync_api import sync_playwright

    errors = []
    with sync_playwright() as p:
        browser = None
        for channel in ("msedge", "chrome"):
            try:
                browser = p.chromium.launch(channel=channel, headless=True)
                break
            except Exception as e:
                errors.append(f"{channel}: {e}")
        if browser is None:
            raise RuntimeError("헤드리스 브라우저 실행 실패: " + " | ".join(errors))

        page = browser.new_page(viewport={"width": 1640, "height": 1100}, device_scale_factor=1)
        url = f"{BASE}/?mode=index&index={index_key}&months={months}"
        page.goto(url, wait_until="networkidle", timeout=90000)
        page.wait_for_selector("#idxScorecardGrid .idx-score-card", timeout=60000)
        page.wait_for_selector("#idxChartsGrid .band-card", timeout=60000)
        page.wait_for_timeout(1600)
        page.evaluate("() => window.dispatchEvent(new Event('resize'))")
        page.wait_for_timeout(800)
        page.locator("#indexModeContainer").screenshot(path=out_png, animations="disabled")
        browser.close()
    return out_png


def main():
    ap = argparse.ArgumentParser(description="My Stock 원격 글로벌 지수 밸류에이션 조회")
    ap.add_argument(
        "target",
        nargs="?",
        default="all",
        help="조회 대상 지수 키 (all | kospi200 | sp500 | nasdaq100 등 index_registry.json 키)",
    )
    ap.add_argument("--months", nargs="+", default=["12", "36", "60", "120", "all"], help="세부지표 기간(개월) 또는 all")
    ap.add_argument("--window", default="120", help="종합 스코어카드 기준 윈도우(개월 또는 all, 기본 120=10년)")
    ap.add_argument("--capture-period", default="120", help="캡처 시 기준 기간(12/36/60/120/all)")
    ap.add_argument("--refresh", action="store_true", help="원천 데이터 강제 최신화")
    ap.add_argument("--no-capture", action="store_true", help="이미지 캡처 생략(Markdown 표만)")
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    srv = ensure_server()
    stamp = datetime.now().strftime("%Y%m%d")

    summary = fetch_summary(args.window, args.refresh)
    months_parsed = [parse_period(m) for m in args.months]

    sections = [build_summary_table(summary)]

    target_lower = args.target.strip().lower()
    if target_lower == "all":
        keys = [it["index_key"] for it in summary.get("items", []) if it.get("status") == "success"]
        capture_key = keys[0] if keys else "kospi200"
    else:
        keys = [target_lower]
        capture_key = target_lower

    for k in keys:
        detail = fetch_detail(k, args.window, False)
        sections.append(build_detail_report(detail, months_parsed))

    sections.append(f"_생성: {datetime.now():%Y-%m-%d %H:%M} · My Stock 글로벌 지수 밸류에이션 엔진_")
    report = "\n".join(sections)

    md_path = os.path.join(args.out_dir, f"index_{target_lower}_{stamp}_valuation.md")
    with open(md_path, "w", encoding="utf-8") as f:
        f.write(report)

    png_path = None
    cap_err = None
    if not args.no_capture:
        png_path = os.path.join(args.out_dir, f"index_{target_lower}_{stamp}_valuation.png")
        try:
            capture_index_dashboard(capture_key, str(args.capture_period), png_path)
        except Exception as e:
            cap_err = str(e)
            png_path = None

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
