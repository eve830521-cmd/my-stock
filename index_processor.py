"""
index_processor.py
글로벌 주요 지수 밸류에이션 가공·통계·스코어카드·방향성 진단 엔진.
- 주봉(W-FRI) 기준 정렬 및 Look-Ahead Bias(선행편향) 원천 차단 (merge_asof backward)
- S&P 500: Shiller ie_data.xls + WorldPERatio + FRED CPIAUCSL + WSJ DY 자동 브릿지로 1990~현재 공백 없는 PER·CAPE·DY·ERP·ECY 산출
- 나스닥 100: WorldPERatio(1990~현재) + FRED CPIAUCSL 기반 10년 실질 CAPE 및 PER·ERP·ECY 산출
- 코스피 200: KRX 공식 일별 PER·선행PER·PBR·배당수익률 우선 적용 (미설정/장애 시 WorldPERatio·FRED 자동 폴백)
- 선형 보간 분위수(10%/50%/90%), 환산지수(금리 연동 ERP 환산지수 포함), 밴드 적합도(Fit/r), 0~100 종합 고/저평가 스코어카드 산출
"""

from __future__ import annotations

import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any

import numpy as np
import pandas as pd

from index_provider import (
    fetch_ecos_daily_rate,
    fetch_fred_series,
    fetch_index_daily_prices,
    fetch_krx_index_fundamental,
    fetch_shiller_sp500,
    fetch_siblis_snapshot,
    fetch_worldperatio_pe,
    fetch_wsj_snapshots,
    get_index_config,
    load_index_registry,
)

# 지표 메타 정의 (positive_only=False 인 ERP/ECY는 음수 구간까지 정상 반영)
METRIC_META: dict[str, dict[str, Any]] = {
    "PER": {
        "label": "주가수익비율 (PER)",
        "short": "PER",
        "unit": "배",
        "invert": False,
        "positive_only": True,
    },
    "PBR": {
        "label": "주가순자산비율 (PBR)",
        "short": "PBR",
        "unit": "배",
        "invert": False,
        "positive_only": True,
    },
    "DY": {
        "label": "배당수익률 (DY)",
        "short": "배당수익률",
        "unit": "%",
        "invert": True,
        "positive_only": True,
    },
    "CAPE": {
        "label": "경기조정 PER (Shiller CAPE)",
        "short": "CAPE",
        "unit": "배",
        "invert": False,
        "positive_only": True,
    },
    "ERP": {
        "label": "일드갭 / 주식위험프리미엄 (ERP)",
        "short": "일드갭(ERP)",
        "unit": "%p",
        "invert": True,
        "positive_only": False,
    },
    "ECY": {
        "label": "실질금리 초과 CAPE 수익률 (ECY)",
        "short": "실질 ECY",
        "unit": "%p",
        "invert": True,
        "positive_only": False,
    },
}

PRESET_MONTHS = [12, 36, 60, 120, "all"]


def _num(v: Any) -> float | None:
    if v is None:
        return None
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def _pos(v: Any) -> float | None:
    f = _num(v)
    return f if (f is not None and f > 0) else None


def _r2(v: Any) -> float | None:
    f = _num(v)
    return round(f, 2) if f is not None else None


def _r1(v: Any) -> float | None:
    f = _num(v)
    return round(f, 1) if f is not None else None


def _to_weekly_prices(df_daily: pd.DataFrame) -> pd.DataFrame:
    """일봉 지수를 주봉(W-FRI) 종가로 집계하되 각 주의 실제 마지막 거래일을 날짜로 유지."""
    if df_daily is None or df_daily.empty:
        return pd.DataFrame(columns=["date", "price"])
    df = df_daily.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.dropna(subset=["date", "close"]).sort_values("date")
    df = df[df["close"] > 0]
    if df.empty:
        return pd.DataFrame(columns=["date", "price"])
    df = df.set_index("date")
    # 주간 마지막 실제 거래일과 종가 보존
    weekly = df.resample("W-FRI").apply(
        lambda g: pd.Series(
            {"actual_date": g.index[-1], "price": float(g["close"].iloc[-1])}
        )
        if not g.empty
        else pd.Series({"actual_date": pd.NaT, "price": np.nan})
    )
    weekly = weekly.dropna(subset=["actual_date", "price"]).reset_index(drop=True)
    weekly = weekly.rename(columns={"actual_date": "date"})
    weekly["date"] = pd.to_datetime(weekly["date"])
    return weekly.sort_values("date").reset_index(drop=True)


def _to_monthly_end_prices(df_daily: pd.DataFrame) -> pd.DataFrame:
    if df_daily is None or df_daily.empty:
        return pd.DataFrame(columns=["date", "price"])
    df = df_daily.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.dropna(subset=["date", "close"]).sort_values("date").set_index("date")
    m = df["close"].resample("ME").last().dropna().reset_index()
    m.columns = ["date", "price"]
    return m


# ---------------------------------------------------------------------------
# 1. 지수별 주봉 시계열 컴파일러
# ---------------------------------------------------------------------------
def _fetch_rates_for_index(cfg: dict[str, Any], refresh: bool) -> tuple[pd.DataFrame, pd.DataFrame, str]:
    rate_source = ""
    df_rate = pd.DataFrame(columns=["date", "value"])
    df_real = pd.DataFrame(columns=["date", "value"])

    ecos_cfg = cfg.get("ecos_rate")
    if ecos_cfg:
        df_ecos, used_ecos = fetch_ecos_daily_rate(
            ecos_cfg["stat_code"], ecos_cfg["item_code"], "20060101", refresh=refresh
        )
        if used_ecos and not df_ecos.empty:
            df_rate = df_ecos
            rate_source = "한국은행 ECOS 일별 국고채 10년물"

    if df_rate.empty and cfg.get("fred_rate_series"):
        df_rate = fetch_fred_series(cfg["fred_rate_series"], refresh=refresh)
        if not df_rate.empty:
            rate_source = f"FRED ({cfg['fred_rate_series']})"

    if cfg.get("fred_real_rate_series"):
        df_real = fetch_fred_series(cfg["fred_real_rate_series"], refresh=refresh)

    return df_rate, df_real, rate_source


def _attach_rates(weekly: pd.DataFrame, df_rate: pd.DataFrame, df_real: pd.DataFrame) -> pd.DataFrame:
    out = weekly.sort_values("date").copy()
    if df_rate is not None and not df_rate.empty:
        r = df_rate[["date", "value"]].rename(columns={"value": "rate_10y"}).sort_values("date")
        out = pd.merge_asof(out, r, on="date", direction="backward")
    else:
        out["rate_10y"] = np.nan

    if df_real is not None and not df_real.empty:
        rr = df_real[["date", "value"]].rename(columns={"value": "real_rate_10y"}).sort_values("date")
        out = pd.merge_asof(out, rr, on="date", direction="backward")
    else:
        out["real_rate_10y"] = np.nan
    return out


def _compile_kospi200(cfg: dict[str, Any], refresh: bool) -> tuple[pd.DataFrame, dict[str, Any], dict[str, Any]]:
    df_daily = fetch_index_daily_prices(cfg, start_date="2000-01-01", refresh=refresh)
    weekly = _to_weekly_prices(df_daily)
    df_rate, df_real, rate_source = _fetch_rates_for_index(cfg, refresh=refresh)

    krx_code = cfg.get("krx_index_code")
    df_krx, krx_status = fetch_krx_index_fundamental(krx_code, start_year=2006, refresh=refresh)

    sources_used = ["FinanceDataReader / Yahoo v8 (주봉 지수)"]
    if rate_source:
        sources_used.append(rate_source)

    forward_snapshot: dict[str, Any] = {
        "as_of": None,
        "trailing_pe": None,
        "forward_pe": None,
        "forward_eps": None,
        "div_yield": None,
        "source": None,
    }

    if df_krx is not None and not df_krx.empty and len(df_krx) >= 30:
        # 공식 KRX 일별 데이터를 주봉 날짜 기준으로 backward 매칭
        sources_used.insert(0, "KRX 정보데이터시스템 공식 일별 PER·선행PER·PBR·배당수익률")
        k = df_krx.sort_values("date").copy()
        if weekly.empty and "close" in k.columns:
            weekly = _to_weekly_prices(k[["date", "close"]].dropna())
        # KRX 데이터 시작일 이후 구간 우선 유지하되, 그 이전 가격도 유지
        merged = pd.merge_asof(
            weekly.sort_values("date"),
            k[["date", "PER", "FWD_PER", "PBR", "DY"]],
            on="date",
            direction="backward",
            tolerance=pd.Timedelta(days=10),
        )
        merged = _attach_rates(merged, df_rate, df_real)

        # 음수/0 이상치 제거 및 EPS·BPS·DPS·ROE·ERP 산출
        for col in ("PER", "FWD_PER", "PBR", "DY"):
            merged[col] = pd.to_numeric(merged[col], errors="coerce")
            merged.loc[merged[col] <= 0, col] = np.nan

        merged["EPS"] = np.where(merged["PER"] > 0, merged["price"] / merged["PER"], np.nan)
        merged["BPS"] = np.where(merged["PBR"] > 0, merged["price"] / merged["PBR"], np.nan)
        merged["DPS"] = np.where(merged["DY"] > 0, merged["price"] * (merged["DY"] / 100.0), np.nan)
        merged["ROE"] = np.where(
            (merged["PER"] > 0) & (merged["PBR"] > 0), (merged["PBR"] / merged["PER"]) * 100.0, np.nan
        )
        merged["CAPE"] = np.nan
        merged["E10"] = np.nan
        merged["ERP"] = np.where(
            (merged["PER"] > 0) & merged["rate_10y"].notna(),
            (100.0 / merged["PER"]) - merged["rate_10y"],
            np.nan,
        )
        merged["ECY"] = np.nan

        # 최신 KRX 선행PER 스냅샷 추출
        valid_fwd = merged.dropna(subset=["FWD_PER"])
        last_row = merged.iloc[-1] if not merged.empty else None
        if not valid_fwd.empty:
            lf = valid_fwd.iloc[-1]
            fwd_pe = _pos(lf["FWD_PER"])
            cur_p = _pos(last_row["price"]) if last_row is not None else _pos(lf["price"])
            forward_snapshot = {
                "as_of": lf["date"].strftime("%Y-%m-%d"),
                "trailing_pe": _r2(last_row["PER"]) if last_row is not None else None,
                "forward_pe": _r2(fwd_pe),
                "forward_eps": _r2(cur_p / fwd_pe) if (cur_p and fwd_pe) else None,
                "div_yield": _r2(last_row["DY"]) if last_row is not None else None,
                "source": "KRX 공식 선행PER",
            }
        elif last_row is not None:
            forward_snapshot["as_of"] = last_row["date"].strftime("%Y-%m-%d")
            forward_snapshot["trailing_pe"] = _r2(last_row["PER"])
            forward_snapshot["div_yield"] = _r2(last_row["DY"])

        # KRX 공식 데이터가 존재하는 구간(2006~)부터 반환
        first_valid = merged["PER"].first_valid_index()
        if first_valid is not None:
            merged = merged.loc[first_valid:].reset_index(drop=True)

        source_info = {
            "mode": krx_status.get("mode", "official_krx"),
            "is_fallback": False,
            "krx_configured": krx_status.get("krx_configured", True),
            "badge_text": "KRX 공식 일별 PER·PBR·배당수익률",
            "detail": krx_status.get("message", ""),
            "sources": sources_used,
            "missing_metrics": [],
        }
        return merged, forward_snapshot, source_info

    # --- 폴백 모드: WorldPERatio 한국 시장 PER (1994~현재) + 주봉 가격 ---
    df_wpr = fetch_worldperatio_pe(cfg.get("worldperatio_url", ""), refresh=refresh)
    sources_used.append("WorldPERatio 한국 시장 월별 PER (폴백)")

    m_price = _to_monthly_end_prices(df_daily)
    if not df_wpr.empty and not m_price.empty:
        m_join = pd.merge_asof(
            df_wpr.sort_values("date"),
            m_price.sort_values("date"),
            on="date",
            direction="backward",
            tolerance=pd.Timedelta(days=45),
        )
        m_join["EPS"] = np.where(
            (m_join["PER"] > 0) & (m_join["price"] > 0), m_join["price"] / m_join["PER"], np.nan
        )
        m_eps = m_join[["date", "EPS"]].dropna().sort_values("date")
        merged = pd.merge_asof(weekly.sort_values("date"), m_eps, on="date", direction="backward")
    else:
        merged = weekly.copy()
        merged["EPS"] = np.nan

    merged = _attach_rates(merged, df_rate, df_real)
    merged["PER"] = np.where(
        (merged["EPS"] > 0) & (merged["price"] > 0), merged["price"] / merged["EPS"], np.nan
    )
    merged["FWD_PER"] = np.nan
    merged["PBR"] = np.nan
    merged["BPS"] = np.nan
    merged["DY"] = np.nan
    merged["DPS"] = np.nan
    merged["ROE"] = np.nan
    merged["CAPE"] = np.nan
    merged["E10"] = np.nan
    merged["ERP"] = np.where(
        (merged["PER"] > 0) & merged["rate_10y"].notna(),
        (100.0 / merged["PER"]) - merged["rate_10y"],
        np.nan,
    )
    merged["ECY"] = np.nan

    first_valid = merged["PER"].first_valid_index()
    if first_valid is not None:
        merged = merged.loc[first_valid:].reset_index(drop=True)

    if not merged.empty:
        last_row = merged.iloc[-1]
        forward_snapshot["as_of"] = last_row["date"].strftime("%Y-%m-%d")
        forward_snapshot["trailing_pe"] = _r2(last_row["PER"])
        forward_snapshot["source"] = "WorldPERatio 한국 PER (폴백)"

    source_info = {
        "mode": "fallback_public",
        "is_fallback": True,
        "krx_configured": krx_status.get("krx_configured", False),
        "badge_text": "공개 소스 폴백 (KRX 계정 .env 등록 시 공식 PER·PBR·DY 활성화)",
        "detail": krx_status.get("message", "KRX_ID/KRX_PW 미설정"),
        "sources": sources_used,
        "missing_metrics": ["PBR", "DY"],
    }
    return merged, forward_snapshot, source_info


def _compile_sp500(cfg: dict[str, Any], refresh: bool) -> tuple[pd.DataFrame, dict[str, Any], dict[str, Any]]:
    df_daily = fetch_index_daily_prices(cfg, start_date="1990-01-01", refresh=refresh)
    weekly = _to_weekly_prices(df_daily)
    df_rate, df_real, rate_source = _fetch_rates_for_index(cfg, refresh=refresh)

    df_shiller = fetch_shiller_sp500(refresh=refresh)
    df_wpr = fetch_worldperatio_pe(cfg.get("worldperatio_url", ""), refresh=refresh)
    df_cpi = fetch_fred_series("CPIAUCSL", refresh=refresh)
    wsj_all = fetch_wsj_snapshots(refresh=refresh)
    wsj = wsj_all.get(cfg.get("wsj_name") or "S&P 500 Index", {})

    sources_used = [
        "Yale Shiller ie_data.xls (1871~ 장기 PER·CAPE·배당)",
        "WorldPERatio + WSJ Market Data (최신 PER·Forward PER·배당수익률)",
        "FRED (DGS10 · DFII10 · CPIAUCSL)",
    ]

    # --- 월별 마스터 펀더멘털 테이블 (1975~현재, Shiller + 최신 구간 자동 브릿지) ---
    m_price = _to_monthly_end_prices(df_daily)

    sh = df_shiller.copy() if not df_shiller.empty else pd.DataFrame(columns=["date", "P", "D", "E", "CPI", "CAPE"])
    if not sh.empty:
        sh = sh[sh["date"] >= pd.Timestamp("1975-01-01")].sort_values("date").reset_index(drop=True)

    # Shiller의 마지막 유효 E 시점 확인
    last_sh_e_date = sh.dropna(subset=["E"])["date"].max() if (not sh.empty and sh["E"].notna().any()) else pd.Timestamp("1990-01-01")
    last_sh_d_row = sh.dropna(subset=["D"]).iloc[-1] if (not sh.empty and sh["D"].notna().any()) else None

    # 월말 타임라인 구축 (1975-01 ~ 최신 주봉 월말)
    end_month = (
        (weekly["date"].max() + pd.offsets.MonthEnd(0))
        if not weekly.empty
        else (pd.Timestamp.today() + pd.offsets.MonthEnd(0))
    )
    month_grid = pd.DataFrame({"date": pd.date_range("1975-01-31", end_month, freq="ME")})

    if not sh.empty:
        month_grid = month_grid.merge(sh[["date", "P", "D", "E", "CPI", "CAPE"]], on="date", how="left")
    else:
        for c in ("P", "D", "E", "CPI", "CAPE"):
            month_grid[c] = np.nan

    # 월말 주가 보강 (^GSPC)
    if not m_price.empty:
        month_grid = month_grid.merge(m_price.rename(columns={"price": "P_mkt"}), on="date", how="left")
        month_grid["P_eff"] = month_grid["P"].fillna(month_grid["P_mkt"])
    else:
        month_grid["P_eff"] = month_grid["P"]

    # FRED CPI 보강
    if not df_cpi.empty:
        cpi_m = df_cpi.copy()
        cpi_m["date"] = cpi_m["date"] + pd.offsets.MonthEnd(0)
        cpi_m = cpi_m.groupby("date", as_index=False)["value"].last().rename(columns={"value": "CPI_fred"})
        month_grid = month_grid.merge(cpi_m, on="date", how="left")
        month_grid["CPI_eff"] = month_grid["CPI"].fillna(month_grid["CPI_fred"]).ffill()
    else:
        month_grid["CPI_eff"] = month_grid["CPI"].ffill()

    # WorldPERatio 월별 PER 병합 -> Shiller E 결측 구간(최근 1~2년)의 명목 EPS 브릿지
    if not df_wpr.empty:
        month_grid = month_grid.merge(df_wpr.rename(columns={"PER": "PER_wpr"}), on="date", how="left")
        month_grid["PER_wpr"] = month_grid["PER_wpr"].ffill(limit=2)
    else:
        month_grid["PER_wpr"] = np.nan

    # E 브릿지: Shiller E 우선, 결측 시 P_eff / PER_wpr 사용
    implied_e = np.where(
        (month_grid["P_eff"] > 0) & (month_grid["PER_wpr"] > 0),
        month_grid["P_eff"] / month_grid["PER_wpr"],
        np.nan,
    )
    month_grid["EPS"] = month_grid["E"].fillna(pd.Series(implied_e, index=month_grid.index)).ffill(limit=3)

    # D 브릿지: Shiller 마지막 D에서 WSJ 최신 배당수익률 기반 내재 DPS까지 선형 보간
    month_grid["DPS"] = month_grid["D"]
    wsj_dy = _pos(wsj.get("div_yield"))
    latest_p = _pos(weekly["price"].iloc[-1]) if not weekly.empty else None
    if wsj_dy and latest_p:
        latest_dps = latest_p * (wsj_dy / 100.0)
        month_grid.loc[month_grid.index[-1], "DPS"] = (
            month_grid.loc[month_grid.index[-1], "DPS"]
            if pd.notna(month_grid.loc[month_grid.index[-1], "DPS"])
            else latest_dps
        )
        month_grid["DPS"] = month_grid["DPS"].interpolate(method="linear").ffill()
    elif last_sh_d_row is not None:
        month_grid["DPS"] = month_grid["DPS"].ffill()

    # Shiller CAPE 최신 구간 브릿지 (CPI 기준 불변 10년 실질 평균 EPS)
    latest_cpi = month_grid["CPI_eff"].dropna().iloc[-1] if month_grid["CPI_eff"].notna().any() else 1.0
    real_e = month_grid["EPS"] * (latest_cpi / month_grid["CPI_eff"])
    real_e10 = real_e.rolling(120, min_periods=100).mean()
    # 명목 환산 10년 평균 EPS (E10_t = real_e10 * CPI_t / latest_cpi) -> CAPE = P_t / E10_t
    e10_calc = real_e10 * (month_grid["CPI_eff"] / latest_cpi)
    e10_shiller = np.where(
        (month_grid["CAPE"] > 0) & (month_grid["P_eff"] > 0),
        month_grid["P_eff"] / month_grid["CAPE"],
        np.nan,
    )
    month_grid["E10"] = pd.Series(e10_shiller, index=month_grid.index).fillna(e10_calc).ffill(limit=3)

    # --- 주봉 매칭 (Look-Ahead Bias 원천 차단: backward asof) ---
    m_fund = month_grid[["date", "EPS", "DPS", "E10"]].dropna(subset=["EPS"]).sort_values("date")
    merged = pd.merge_asof(weekly.sort_values("date"), m_fund, on="date", direction="backward")
    merged = _attach_rates(merged, df_rate, df_real)

    merged["PER"] = np.where(merged["EPS"] > 0, merged["price"] / merged["EPS"], np.nan)
    merged["CAPE"] = np.where(merged["E10"] > 0, merged["price"] / merged["E10"], np.nan)
    merged["DY"] = np.where(
        (merged["DPS"] > 0) & (merged["price"] > 0), (merged["DPS"] / merged["price"]) * 100.0, np.nan
    )
    merged["PBR"] = np.nan
    merged["BPS"] = np.nan
    merged["ROE"] = np.nan
    merged["FWD_PER"] = np.nan
    merged["ERP"] = np.where(
        (merged["PER"] > 0) & merged["rate_10y"].notna(),
        (100.0 / merged["PER"]) - merged["rate_10y"],
        np.nan,
    )
    merged["ECY"] = np.where(
        (merged["CAPE"] > 0) & merged["real_rate_10y"].notna(),
        (100.0 / merged["CAPE"]) - merged["real_rate_10y"],
        np.nan,
    )

    first_valid = merged["PER"].first_valid_index()
    if first_valid is not None:
        merged = merged.loc[first_valid:].reset_index(drop=True)

    fwd_pe = _pos(wsj.get("forward_pe"))
    forward_snapshot = {
        "as_of": wsj.get("as_of") or (merged["date"].iloc[-1].strftime("%Y-%m-%d") if not merged.empty else None),
        "trailing_pe": _r2(wsj.get("trailing_pe")) or (_r2(merged["PER"].iloc[-1]) if not merged.empty else None),
        "forward_pe": _r2(fwd_pe),
        "forward_eps": _r2(latest_p / fwd_pe) if (latest_p and fwd_pe) else None,
        "div_yield": _r2(wsj.get("div_yield")) or (_r2(merged["DY"].iloc[-1]) if not merged.empty else None),
        "source": wsj.get("source") or "Shiller / WorldPERatio",
    }

    source_info = {
        "mode": "official_us",
        "is_fallback": False,
        "krx_configured": None,
        "badge_text": "Shiller · WorldPERatio · WSJ · FRED (1990~현재)",
        "detail": f"Shiller 확정 EPS({last_sh_e_date.strftime('%Y-%m')}) + 이후 구간 WorldPERatio/FRED CPI/WSJ 자동 연결",
        "sources": sources_used,
        "missing_metrics": ["PBR"],
    }
    return merged, forward_snapshot, source_info


def _compile_nasdaq100(cfg: dict[str, Any], refresh: bool) -> tuple[pd.DataFrame, dict[str, Any], dict[str, Any]]:
    df_daily = fetch_index_daily_prices(cfg, start_date="1990-01-01", refresh=refresh)
    weekly = _to_weekly_prices(df_daily)
    df_rate, df_real, rate_source = _fetch_rates_for_index(cfg, refresh=refresh)

    df_wpr = fetch_worldperatio_pe(cfg.get("worldperatio_url", ""), refresh=refresh)
    df_cpi = fetch_fred_series("CPIAUCSL", refresh=refresh)
    wsj_all = fetch_wsj_snapshots(refresh=refresh)
    wsj = wsj_all.get(cfg.get("wsj_name") or "NASDAQ 100 Index", {})
    siblis = fetch_siblis_snapshot(cfg.get("siblis_url", ""), refresh=refresh)

    sources_used = [
        "WorldPERatio (1990~현재 월별 나스닥 100 PER)",
        "WSJ Market Data + Siblis Research (최신 Trailing/Forward PER · CAPE · DY)",
        "FRED (DGS10 · DFII10 · CPIAUCSL)",
    ]

    m_price = _to_monthly_end_prices(df_daily)
    if not df_wpr.empty and not m_price.empty:
        m_join = pd.merge_asof(
            df_wpr.sort_values("date"),
            m_price.sort_values("date"),
            on="date",
            direction="backward",
            tolerance=pd.Timedelta(days=45),
        )
        m_join["EPS"] = np.where(
            (m_join["PER"] > 0) & (m_join["price"] > 0), m_join["price"] / m_join["PER"], np.nan
        )
        # FRED CPI 결합으로 나스닥 100 10년 실질 CAPE (2000~현재) 산출
        if not df_cpi.empty:
            cpi_m = df_cpi.copy()
            cpi_m["date"] = cpi_m["date"] + pd.offsets.MonthEnd(0)
            cpi_m = cpi_m.groupby("date", as_index=False)["value"].last().rename(columns={"value": "CPI"})
            m_join = pd.merge_asof(m_join.sort_values("date"), cpi_m.sort_values("date"), on="date", direction="backward")
            m_join["CPI"] = m_join["CPI"].ffill()
            latest_cpi = m_join["CPI"].dropna().iloc[-1] if m_join["CPI"].notna().any() else 1.0
            real_e = m_join["EPS"] * (latest_cpi / m_join["CPI"])
            real_e10 = real_e.rolling(120, min_periods=100).mean()
            m_join["E10"] = real_e10 * (m_join["CPI"] / latest_cpi)
        else:
            m_join["E10"] = m_join["EPS"].rolling(120, min_periods=100).mean()

        m_fund = m_join[["date", "EPS", "E10"]].dropna(subset=["EPS"]).sort_values("date")
        merged = pd.merge_asof(weekly.sort_values("date"), m_fund, on="date", direction="backward")
    else:
        merged = weekly.copy()
        merged["EPS"] = np.nan
        merged["E10"] = np.nan

    merged = _attach_rates(merged, df_rate, df_real)
    merged["PER"] = np.where(merged["EPS"] > 0, merged["price"] / merged["EPS"], np.nan)
    merged["CAPE"] = np.where(merged["E10"] > 0, merged["price"] / merged["E10"], np.nan)
    merged["PBR"] = np.nan
    merged["BPS"] = np.nan
    merged["DY"] = np.nan
    merged["DPS"] = np.nan
    merged["ROE"] = np.nan
    merged["FWD_PER"] = np.nan
    merged["ERP"] = np.where(
        (merged["PER"] > 0) & merged["rate_10y"].notna(),
        (100.0 / merged["PER"]) - merged["rate_10y"],
        np.nan,
    )
    merged["ECY"] = np.where(
        (merged["CAPE"] > 0) & merged["real_rate_10y"].notna(),
        (100.0 / merged["CAPE"]) - merged["real_rate_10y"],
        np.nan,
    )

    first_valid = merged["PER"].first_valid_index()
    if first_valid is not None:
        merged = merged.loc[first_valid:].reset_index(drop=True)

    latest_p = _pos(merged["price"].iloc[-1]) if not merged.empty else None
    fwd_pe = _pos(wsj.get("forward_pe")) or _pos(siblis.get("forward_pe"))
    forward_snapshot = {
        "as_of": wsj.get("as_of") or (merged["date"].iloc[-1].strftime("%Y-%m-%d") if not merged.empty else None),
        "trailing_pe": _r2(wsj.get("trailing_pe")) or _r2(siblis.get("trailing_pe")) or (_r2(merged["PER"].iloc[-1]) if not merged.empty else None),
        "forward_pe": _r2(fwd_pe),
        "forward_eps": _r2(latest_p / fwd_pe) if (latest_p and fwd_pe) else None,
        "div_yield": _r2(wsj.get("div_yield")),
        "siblis_cape": _r2(siblis.get("cape")),
        "source": "WSJ Market Data" if wsj.get("forward_pe") else (siblis.get("source") or "WorldPERatio"),
    }

    source_info = {
        "mode": "official_us",
        "is_fallback": False,
        "krx_configured": None,
        "badge_text": "WorldPERatio · WSJ · Siblis · FRED (1990~현재)",
        "detail": "월별 PER 기반 주봉 정합 + FRED CPI 10년 실질 CAPE + WSJ/Siblis Forward PER",
        "sources": sources_used,
        "missing_metrics": ["PBR", "DY"],
    }
    return merged, forward_snapshot, source_info


def _compile_generic_index(cfg: dict[str, Any], refresh: bool) -> tuple[pd.DataFrame, dict[str, Any], dict[str, Any]]:
    """index_registry.json에 신규 지수(코스닥150, 다우존스, 러셀2000, 니케이225 등) 추가 시 자동 라우팅."""
    if cfg.get("krx_index_code"):
        return _compile_kospi200(cfg, refresh)
    if cfg.get("shiller_enabled"):
        return _compile_sp500(cfg, refresh)
    return _compile_nasdaq100(cfg, refresh)


# ---------------------------------------------------------------------------
# 2. 통계(선형 분위수) · 환산지수 · 방향성 적합도 · 종합 스코어카드
# ---------------------------------------------------------------------------
def slice_by_months(df: pd.DataFrame, months: int | str) -> tuple[pd.DataFrame, int, bool]:
    if df is None or df.empty:
        return pd.DataFrame(), 0, True
    end = df["date"].iloc[-1]
    start_all = df["date"].iloc[0]
    total_m = max(1, round((end - start_all).days / 30.4375))
    if months == "all" or str(months).lower() in ("all", "전체") or int(months) >= total_m:
        return df, total_m, True
    m = int(months)
    target = end - pd.DateOffset(months=m)
    sliced = df[df["date"] >= target]
    if len(sliced) < 5:
        sliced = df
    return sliced, m, False


def calc_metric_band_stats(df: pd.DataFrame, metric_key: str) -> dict[str, Any] | None:
    if df is None or df.empty or metric_key not in df.columns:
        return None
    meta = METRIC_META[metric_key]
    raw = pd.to_numeric(df[metric_key], errors="coerce").dropna()
    if meta["positive_only"]:
        raw = raw[raw > 0]
    raw = raw[np.isfinite(raw)]
    if raw.empty:
        return None

    cur = _num(df[metric_key].iloc[-1])
    if meta["positive_only"] and (cur is None or cur <= 0):
        # 마지막 행이 결측이면 최근 4주 이내 마지막 유효값 조회
        tail_valid = raw.iloc[-1] if not raw.empty else None
        cur = float(tail_valid) if tail_valid is not None else None

    pct_raw = None
    overval_pct = None
    if cur is not None:
        pct_raw = float((raw <= cur).mean() * 100.0)
        overval_pct = (100.0 - pct_raw) if meta["invert"] else pct_raw

    return {
        "count": int(raw.size),
        "current": _r2(cur),
        "min": _r2(float(raw.min())),
        "p10": _r2(float(raw.quantile(0.10, interpolation="linear"))),
        "median": _r2(float(raw.quantile(0.50, interpolation="linear"))),
        "p90": _r2(float(raw.quantile(0.90, interpolation="linear"))),
        "max": _r2(float(raw.max())),
        "percentile_raw": _r1(pct_raw),
        "overval_percentile": _r1(overval_pct),
    }


def calc_implied_index(metric_key: str, row: dict[str, Any] | pd.Series, band_val: float | None) -> float | None:
    bv = _num(band_val)
    if bv is None:
        return None
    raw = None
    if metric_key == "PER":
        eps = _pos(row.get("EPS"))
        if eps and bv > 0:
            raw = eps * bv
    elif metric_key == "PBR":
        bps = _pos(row.get("BPS"))
        if bps and bv > 0:
            raw = bps * bv
    elif metric_key == "DY":
        dps = _pos(row.get("DPS"))
        if dps and bv > 0:
            raw = dps / (bv / 100.0)
    elif metric_key == "CAPE":
        e10 = _pos(row.get("E10"))
        if e10 and bv > 0:
            raw = e10 * bv
    elif metric_key == "ERP":
        eps = _pos(row.get("EPS"))
        r10 = _num(row.get("rate_10y"))
        if eps and r10 is not None:
            req_yield = r10 + bv
            if req_yield > 0.5:  # 0.5% 미만 극단 발산 방지
                raw = eps * (100.0 / req_yield)
    elif metric_key == "ECY":
        e10 = _pos(row.get("E10"))
        rr10 = _num(row.get("real_rate_10y"))
        if e10 and rr10 is not None:
            req_yield = rr10 + bv
            if req_yield > 0.5:
                raw = e10 * (100.0 / req_yield)
    if raw is None or not math.isfinite(raw) or raw <= 0:
        return None
    return round(raw, 2)


def _pearson(xs: list[float], ys: list[float]) -> float | None:
    pairs = [(x, y) for x, y in zip(xs, ys) if _num(x) is not None and _num(y) is not None]
    if len(pairs) < 5:
        return None
    a = np.array(pairs, dtype=float)
    dx = a[:, 0] - a[:, 0].mean()
    dy = a[:, 1] - a[:, 1].mean()
    den = math.sqrt(float((dx * dx).sum() * (dy * dy).sum()))
    if den <= 1e-12:
        return None
    return max(-1.0, min(1.0, float((dx * dy).sum() / den)))


def evaluate_index_alignment(df_slice: pd.DataFrame, metric_keys: list[str], min_dy: float = 1.5) -> dict[str, Any]:
    """
    my-stock의 evaluateValuationAlignment 로직을 지수(PER·PBR·DY·CAPE·ERP)로 확장.
    - 밴드 적합도(fit): 0.55 * R²_band + 0.45 * 평균회귀 -> 0~100점
    - 차트선 동행(visual): 피어슨 r (역방향 지표는 -r)
    """
    n = len(df_slice)
    if n < 10:
        return {"winner_fit": None, "winner_visual": None, "metrics": {}}

    prices = df_slice["price"].tolist()
    h = 4 if n <= 32 else (8 if n <= 60 else 13)
    metrics_out: dict[str, Any] = {}

    for mk in metric_keys:
        if mk not in df_slice.columns or mk not in METRIC_META:
            continue
        meta = METRIC_META[mk]
        vals = df_slice[mk].tolist()
        invert = meta["invert"]
        pos_only = meta["positive_only"]

        valid_vals = [(_pos(v) if pos_only else _num(v)) for v in vals]
        non_null = [v for v in valid_vals if v is not None]
        if len(non_null) < 8:
            metrics_out[mk] = {"eligible": False, "excluded_reason": "데이터 부족", "fit_score": None, "vis_aligned": None}
            continue

        eligible = True
        excl_reason = None
        if mk == "DY":
            med_dy = float(np.median(non_null))
            if med_dy < min_dy:
                eligible = False
                excl_reason = f"저배당 참고 (중앙 {med_dy:.2f}% < {min_dy}%)"

        # 1) R²_band
        r2_val = None
        if pos_only:
            lp, lm = [], []
            for p, m in zip(prices, valid_vals):
                p_ok = _pos(p)
                if p_ok and m and m > 0:
                    lp.append(math.log(p_ok))
                    lm.append(math.log(m))
            if len(lp) >= 6:
                vp, vm = float(np.var(lp)), float(np.var(lm))
                if vp > 1e-12:
                    r2_val = 1.0 - (vm / vp)
        else:
            # ERP / ECY: 중앙값 기준 내재 적정지수 대비 로그 괴리 분산으로 R²_band 산출
            med_m = float(np.median(non_null))
            lp, lr = [], []
            for idx_i, (_, row) in enumerate(df_slice.iterrows()):
                p_ok = _pos(row.get("price"))
                fair_p = calc_implied_index(mk, row, med_m)
                if p_ok and fair_p and fair_p > 0:
                    lp.append(math.log(p_ok))
                    lr.append(math.log(p_ok / fair_p))
            if len(lp) >= 6:
                vp, vr = float(np.var(lp)), float(np.var(lr))
                if vp > 1e-12:
                    r2_val = 1.0 - (vr / vp)

        # 2) 평균회귀(h주 후 수익률과 멀티플 상관)
        rev_val = None
        if n >= h + 6:
            xs, ys = [], []
            for i in range(n - h):
                p0, p1, m = _pos(prices[i]), _pos(prices[i + h]), valid_vals[i]
                if p0 and p1 and m is not None:
                    xs.append(math.log(m) if (pos_only and m > 0) else float(m))
                    ys.append(math.log(p1 / p0))
            r_rev = _pearson(xs, ys)
            if r_rev is not None:
                rev_val = r_rev if invert else -r_rev

        fit_score = None
        if r2_val is not None and rev_val is not None:
            raw = 0.55 * max(-1.0, min(1.0, r2_val)) + 0.45 * rev_val
            fit_score = round((raw + 1.0) * 50.0, 1)

        # 3) 차트선 동행(r)
        vp_vis, vm_vis = [], []
        for p, m in zip(prices, valid_vals):
            p_ok = _pos(p)
            if p_ok and m is not None:
                vp_vis.append(p_ok)
                vm_vis.append(float(m))
        raw_r = _pearson(vp_vis, vm_vis)
        vis_aligned = ((-raw_r) if invert else raw_r) if raw_r is not None else None

        metrics_out[mk] = {
            "eligible": eligible,
            "excluded_reason": excl_reason,
            "r2": _r2(r2_val),
            "rev": _r2(rev_val),
            "fit_score": fit_score,
            "vis_aligned": _r2(vis_aligned),
            "vis_raw": _r2(raw_r),
        }

    ranked_fit = sorted(
        [(k, v["fit_score"]) for k, v in metrics_out.items() if v.get("eligible") and v.get("fit_score") is not None],
        key=lambda t: t[1],
        reverse=True,
    )
    ranked_vis = sorted(
        [(k, v["vis_aligned"]) for k, v in metrics_out.items() if v.get("eligible") and v.get("vis_aligned") is not None],
        key=lambda t: t[1],
        reverse=True,
    )

    return {
        "winner_fit": ranked_fit[0][0] if ranked_fit else None,
        "winner_fit_score": ranked_fit[0][1] if ranked_fit else None,
        "winner_visual": ranked_vis[0][0] if ranked_vis else None,
        "winner_visual_r": ranked_vis[0][1] if ranked_vis else None,
        "metrics": metrics_out,
    }


def score_to_signal(score: float | None) -> dict[str, str]:
    if score is None:
        return {"grade": "판정불가", "code": "unknown", "color": "#94a3b8", "comment": "유효 지표 부족"}
    if score < 15:
        return {"grade": "극저평가", "code": "deep_under", "color": "#22c55e", "comment": "역사적 바닥권 · 분할매수 우위"}
    if score < 35:
        return {"grade": "저평가", "code": "under", "color": "#38bdf8", "comment": "역사적 하단 · 매수 유리 구간"}
    if score < 65:
        return {"grade": "적정 가치", "code": "fair", "color": "#e2e8f0", "comment": "역사적 중립 · 추세/실적 확인"}
    if score < 85:
        return {"grade": "고평가", "code": "over", "color": "#f59e0b", "comment": "역사적 상단 · 추격 매수 경계"}
    return {"grade": "과열 경계", "code": "bubble", "color": "#ef4444", "comment": "역사적 극상단 · 비중 축소·리스크 관리"}


def compute_composite_score(
    band_stats_map: dict[str, dict[str, Any] | None], weights: dict[str, float]
) -> dict[str, Any]:
    active_items = []
    weight_sum = 0.0
    for mk, w in (weights or {}).items():
        st = band_stats_map.get(mk)
        if st and st.get("overval_percentile") is not None and w > 0:
            active_items.append((mk, w, float(st["overval_percentile"]), st.get("current")))
            weight_sum += w

    if weight_sum <= 0 or not active_items:
        return {
            "score": None,
            "signal": score_to_signal(None),
            "breakdown": [],
        }

    total_score = 0.0
    breakdown = []
    for mk, w, ov_pct, cur in active_items:
        norm_w = w / weight_sum
        contrib = norm_w * ov_pct
        total_score += contrib
        breakdown.append(
            {
                "metric": mk,
                "label": METRIC_META[mk]["short"],
                "unit": METRIC_META[mk]["unit"],
                "current": cur,
                "overval_percentile": round(ov_pct, 1),
                "weight_pct": round(norm_w * 100.0, 1),
                "contribution": round(contrib, 1),
            }
        )

    score_final = round(total_score, 1)
    return {
        "score": score_final,
        "signal": score_to_signal(score_final),
        "breakdown": breakdown,
    }


def _clean_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    if df is None or df.empty:
        return []
    cols = [
        "date",
        "price",
        "PER",
        "FWD_PER",
        "PBR",
        "DY",
        "CAPE",
        "ERP",
        "ECY",
        "EPS",
        "BPS",
        "DPS",
        "E10",
        "ROE",
        "rate_10y",
        "real_rate_10y",
    ]
    out = []
    for _, row in df.iterrows():
        rec: dict[str, Any] = {}
        for c in cols:
            if c not in df.columns:
                rec[c] = None
            elif c == "date":
                rec[c] = pd.to_datetime(row[c]).strftime("%Y-%m-%d")
            else:
                v = _num(row[c])
                rec[c] = round(v, 4) if v is not None else None
        out.append(rec)
    return out


# ---------------------------------------------------------------------------
# 3. Public Service Entrypoints (app.py & remote_index_valuation.py 호출용)
# ---------------------------------------------------------------------------
def build_index_payload(
    index_key: str, months: int | str = 120, refresh: bool = False
) -> dict[str, Any]:
    cfg = get_index_config(index_key)
    if not cfg:
        raise KeyError(f"등록되지 않은 지수 키입니다: {index_key}")

    df, forward_snapshot, source_info = _compile_generic_index(cfg, refresh=refresh)
    if df.empty:
        raise RuntimeError(f"'{cfg['name']}'의 주봉 지수 데이터를 수집하지 못했습니다.")

    sliced, eff_months, is_full = slice_by_months(df, months)
    last_row = df.iloc[-1]

    # 선택 기간(기본 10년) 기준 각 지표별 밴드 통계 + 환산지수
    band_stats: dict[str, Any] = {}
    implied_levels: dict[str, Any] = {}
    for mk in cfg.get("charts", []):
        st = calc_metric_band_stats(sliced, mk)
        band_stats[mk] = st
        if st:
            implied_levels[mk] = {
                "min": calc_implied_index(mk, last_row, st["min"]),
                "p10": calc_implied_index(mk, last_row, st["p10"]),
                "median": calc_implied_index(mk, last_row, st["median"]),
                "p90": calc_implied_index(mk, last_row, st["p90"]),
                "max": calc_implied_index(mk, last_row, st["max"]),
            }
        else:
            implied_levels[mk] = None

    composite = compute_composite_score(band_stats, cfg.get("score_weights", {}))

    # 기간별 방향성 진단 매트릭스 (12/36/60/120/all)
    align_matrix: dict[str, Any] = {}
    align_metrics = cfg.get("align_metrics") or cfg.get("charts") or ["PER"]
    min_dy = float(cfg.get("min_dy_for_align", 1.5))
    for pm in PRESET_MONTHS:
        ps, p_eff, p_full = slice_by_months(df, pm)
        key_s = "all" if pm == "all" else str(pm)
        res = evaluate_index_alignment(ps, align_metrics, min_dy=min_dy)
        res["eff_months"] = p_eff
        res["is_full"] = p_full
        align_matrix[key_s] = res

    # 현재 최신 스냅샷 요약
    latest_summary = {
        "date": last_row["date"].strftime("%Y-%m-%d"),
        "price": _r2(last_row.get("price")),
        "PER": _r2(last_row.get("PER")),
        "FWD_PER": _r2(forward_snapshot.get("forward_pe") or last_row.get("FWD_PER")),
        "PBR": _r2(last_row.get("PBR")),
        "DY": _r2(last_row.get("DY") if pd.notna(last_row.get("DY")) else forward_snapshot.get("div_yield")),
        "CAPE": _r2(last_row.get("CAPE")),
        "ERP": _r2(last_row.get("ERP")),
        "ECY": _r2(last_row.get("ECY")),
        "EPS": _r2(last_row.get("EPS")),
        "BPS": _r2(last_row.get("BPS")),
        "DPS": _r2(last_row.get("DPS")),
        "E10": _r2(last_row.get("E10")),
        "ROE": _r2(last_row.get("ROE")),
        "rate_10y": _r2(last_row.get("rate_10y")),
        "real_rate_10y": _r2(last_row.get("real_rate_10y")),
    }

    return {
        "status": "success",
        "index_key": index_key,
        "meta": {
            "key": cfg["key"],
            "name": cfg["name"],
            "english_name": cfg["english_name"],
            "market": cfg["market"],
            "unit": cfg.get("unit", "pt"),
            "rate_label": cfg.get("rate_label", "10년 국채금리"),
            "description": cfg.get("description", ""),
            "charts": cfg.get("charts", []),
            "align_metrics": align_metrics,
            "score_weights": cfg.get("score_weights", {}),
            "min_dy_for_align": min_dy,
        },
        "window": {
            "requested_months": months,
            "effective_months": eff_months,
            "is_full": is_full,
            "start_date": sliced["date"].iloc[0].strftime("%Y-%m-%d") if not sliced.empty else None,
            "end_date": sliced["date"].iloc[-1].strftime("%Y-%m-%d") if not sliced.empty else None,
            "full_start_date": df["date"].iloc[0].strftime("%Y-%m-%d"),
            "full_end_date": df["date"].iloc[-1].strftime("%Y-%m-%d"),
            "total_weeks": int(len(df)),
        },
        "latest": latest_summary,
        "forward_snapshot": forward_snapshot,
        "source_info": source_info,
        "composite": composite,
        "band_stats": band_stats,
        "implied_levels": implied_levels,
        "align_matrix": align_matrix,
        "series": _clean_records(df),
        "generated_at": datetime.now().isoformat(timespec="seconds"),
    }


def build_all_indices_summary(months: int | str = 120, refresh: bool = False) -> dict[str, Any]:
    """등록된 모든 지수의 스코어카드 요약을 병렬 수집해 한 번에 반환."""
    reg = load_index_registry()
    indices_cfg = reg.get("indices", [])

    def _worker(c: dict[str, Any]) -> dict[str, Any]:
        k = c["key"]
        try:
            payload = build_index_payload(k, months=months, refresh=refresh)
            return {
                "status": "success",
                "index_key": k,
                "meta": payload["meta"],
                "window": payload["window"],
                "latest": payload["latest"],
                "forward_snapshot": payload["forward_snapshot"],
                "source_info": payload["source_info"],
                "composite": payload["composite"],
                "band_stats": payload["band_stats"],
                "implied_levels": payload["implied_levels"],
            }
        except Exception as e:
            return {
                "status": "error",
                "index_key": k,
                "meta": {
                    "key": k,
                    "name": c.get("name", k),
                    "english_name": c.get("english_name", k),
                    "market": c.get("market", ""),
                },
                "error": str(e),
            }

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=min(4, max(1, len(indices_cfg)))) as ex:
        futs = [ex.submit(_worker, c) for c in indices_cfg]
        for fut in futs:
            results.append(fut.result())

    return {
        "status": "success",
        "months": months,
        "default_months": reg.get("default_months", 120),
        "preset_months": reg.get("preset_months", PRESET_MONTHS),
        "items": results,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
    }
