"""Calcula la recepción web por día de ensayo y genera el gráfico del README."""
import csv
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV = ROOT / "documentos/Evidencias_Pruebas/datos/lecturas_pagina_20nov_06dic.csv"
START = int(datetime.fromisoformat("2026-11-20T22:00:00-03:00").timestamp())
DAY = 86400
INTERVAL = 300


def main():
    with CSV.open(encoding="utf-8") as stream:
        times = [int(row["epoch"]) for row in csv.DictReader(stream)]
    window = [t for t in times if START <= t < START + 7 * DAY]
    unique = set(window)
    expected = 7 * DAY // INTERVAL
    print(f"{len(unique)}/{expected} ({len(unique)/expected:.1%}), duplicados: {len(window)-len(unique)}")
    chart = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 940 310">',
             '<rect width="940" height="310" rx="16" fill="#edf6f8"/>',
             '<g font-family="sans-serif" font-size="18" fill="#11394e">',
             '<text x="32" y="40" font-weight="bold">Lecturas recibidas por día</text>',
             '<text x="908" y="40" text-anchor="end">288 previstas cada 24 h</text>']
    for i in range(7):
        count = sum((t - START) // DAY == i for t in unique)
        x = 81 + i * 129
        y = 254 - 162 * count / (DAY // INTERVAL)
        chart.extend([f'<rect x="{x-41}" y="92" width="82" height="162" fill="#b5d6dc"/>',
                      f'<rect x="{x-41}" y="{y}" width="82" height="{254-y}" fill="#087f80"/>',
                      f'<text x="{x}" y="81" text-anchor="middle">{count}</text>',
                      f'<text x="{x}" y="284" text-anchor="middle">{20+i} nov</text>'])
    chart.append('</g></svg>')
    (ROOT / "docs/figuras/recepcion.svg").write_text("\n".join(chart), encoding="utf-8")


if __name__ == "__main__":
    main()
