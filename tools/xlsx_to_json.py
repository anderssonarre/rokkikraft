# Läser drivlineregistret (Rokkiralli_motorer_vaxellador.xlsx) och sparar flikarna som JSON för tools/drivlina_gen.mjs.
# Användning: python3 tools/xlsx_to_json.py Rokkiralli_motorer_vaxellador.xlsx /tmp/drivlina.json
import sys, json, openpyxl
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
out = {}
for name in ['Motorregister', 'Växellådor', 'Kombinationer', 'Byggförslag', 'Val och källnoter', 'V8-betyg']:
    ws = wb[name]
    out[name] = [r for r in ws.iter_rows(min_row=4, values_only=True) if any(v is not None for v in r)]
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, default=str, indent=0)
