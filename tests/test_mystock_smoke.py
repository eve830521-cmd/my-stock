"""Lightweight offline smoke tests for my-stock."""

from __future__ import annotations

import pandas as pd

import app
import data_processor as dp
import database
import remote_valuation as rv


def test_mystock_root_and_paths() -> None:
    assert database.MYSTOCK_ROOT.name == "my-stock"
    assert database.MY_LIST_DIR == database.MYSTOCK_ROOT / "my-list"
    assert "my-stock" in str(database.DB_PATH)
    assert app.STATIC_DIR == database.MYSTOCK_ROOT / "static"


def test_parse_financial_data_controlling_equity_and_fallback() -> None:
    # Consolidated statement with non-controlling interest
    cfs_items = [
        {"sj_div": "BS", "account_id": "ifrs-full_Equity", "account_nm": "자본총계", "thstrm_amount": "380000000000"},
        {"sj_div": "BS", "account_id": "ifrs-full_EquityAttributableToOwnersOfParent", "account_nm": "지배기업소유지분", "thstrm_amount": "270000000000"},
        {"sj_div": "IS", "account_id": "ifrs-full_ProfitLoss", "account_nm": "당기순이익", "thstrm_amount": "40000000000"},
        {"sj_div": "IS", "account_id": "ifrs-full_ProfitLossAttributableToOwnersOfParent", "account_nm": "지배기업소유주지분순이익", "thstrm_amount": "30000000000"},
    ]
    parsed_cfs = dp.parse_financial_data(cfs_items)
    assert parsed_cfs["자본총계"] == 380_000_000_000
    assert parsed_cfs["지배자본"] == 270_000_000_000
    assert parsed_cfs["지배순이익"] == 30_000_000_000

    # Separate statement without controlling equity falls back to total equity
    ofs_items = [
        {"sj_div": "BS", "account_id": "ifrs-full_Equity", "account_nm": "자본총계", "thstrm_amount": "150000000000"},
    ]
    parsed_ofs = dp.parse_financial_data(ofs_items)
    assert parsed_ofs["지배자본"] == 150_000_000_000


def test_tax_rate_and_statutory_report_date() -> None:
    assert dp.get_tax_rate(100_000_000, 2025) == 0.09
    assert dp.get_tax_rate(10_000_000_000, 2025) == 0.19
    assert dp.get_tax_rate(100_000_000_000, 2025) == 0.21
    assert dp.get_tax_rate(500_000_000_000, 2025) == 0.24
    assert dp.get_tax_rate(100_000_000_000, 2022) == 0.22
    assert dp.get_tax_rate(-1, 2025) == 0.0

    # Amended rcept_no from a later year falls back to statutory filing date
    ts = dp._resolve_valid_report_date(2024, "1Q", "20260701000123")
    assert str(pd.to_datetime(ts).date()) == "2024-05-15"


def test_remote_valuation_fit_score_min_samples_6() -> None:
    assert rv._band_r2([100, 110, 120, 130, 140], [1.0, 1.1, 1.2, 1.3, 1.4]) is None
    assert rv._band_r2([100, 110, 120, 130, 140, 150], [1.0, 1.1, 1.2, 1.3, 1.4, 1.5]) is not None


def test_yahoo_fallback_divergence_guard() -> None:
    dates = [f"2025-01-{d:02d}" for d in range(1, 16)]
    stale = [{"date": d, "price": 10000.0} for d in dates]

    # Within 1.5% tolerance -> accepted
    cand_ok = [{"date": d, "price": 10050.0} for d in dates]
    ok, med = database._validate_fallback_against_cache(cand_ok, stale, max_median_diff_pct=1.5)
    assert ok is True
    assert med is not None and med < 1.0

    # 2x split mismatch (like GST Yahoo Close) -> rejected
    cand_2x = [{"date": d, "price": 20000.0} for d in dates]
    ok_2x, med_2x = database._validate_fallback_against_cache(cand_2x, stale, max_median_diff_pct=1.5)
    assert ok_2x is False
    assert med_2x is not None and med_2x > 90.0

    # 2.0% systematic offset (like Comico Yahoo Close) -> rejected
    cand_2pct = [{"date": d, "price": 9800.0} for d in dates]
    ok_2pct, med_2pct = database._validate_fallback_against_cache(cand_2pct, stale, max_median_diff_pct=1.5)
    assert ok_2pct is False
    assert med_2pct is not None and abs(med_2pct - 2.0) < 0.01


def test_naver_mobile_parser_offline(monkeypatch) -> None:
    from datetime import datetime

    class DummyResp:
        status_code = 200
        text = "ok"

        def json(self):
            return [
                {
                    "localDate": "20261229",
                    "openPrice": 42000.0,
                    "highPrice": 43000.0,
                    "lowPrice": 41500.0,
                    "closePrice": 42750.0,
                    "accumulatedTradingVolume": 123456,
                },
                {
                    "localDate": "20261230",
                    "openPrice": 42750.0,
                    "highPrice": 42900.0,
                    "lowPrice": 42400.0,
                    "closePrice": 42600.0,
                    "accumulatedTradingVolume": 98765,
                },
            ]

    monkeypatch.setattr(database._http_session, "get", lambda *a, **kw: DummyResp())
    df = database._fetch_naver_mobile_daily_prices("083450", datetime(2026, 12, 1), datetime(2026, 12, 31))
    assert len(df) == 2
    assert float(df.iloc[-1]["Close"]) == 42600.0
    assert list(df.columns) == ["Open", "High", "Low", "Close", "Volume"]
