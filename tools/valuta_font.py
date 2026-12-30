# Bygger assets/font/rokkiraha.woff2: valutatecknet (ett litet r som aldrig blir versalt) ur Inter (SIL Open Font License 1.1).
# python3 tools/valuta_font.py <inter-latin-wght-normal.woff2>
import sys
from fontTools.ttLib import TTFont
from fontTools import subset
f = TTFont(sys.argv[1]); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = []; o.name_IDs = [0, 13, 14]; o.notdef_outline = True
s = subset.Subsetter(o); s.populate(unicodes=[0x72]); s.subset(f)
g = f.getBestCmap()[0x72]
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
t = CmapSubtable.newSubtable(12); t.platformID, t.platEncID, t.language, t.cmap = 3, 10, 0, {0x1D5CB: g}; t.format, t.reserved, t.length, t.nGroups = 12, 0, 0, 0
t4 = CmapSubtable.newSubtable(4); t4.platformID, t4.platEncID, t4.language, t4.cmap = 3, 1, 0, {}
f['cmap'].tables = [t4, t]; f.flavor = 'woff2'; f.save('assets/font/rokkiraha.woff2')
