# Kouvola – Tykkimäen moottorirata: spåras ur spelarens färgkodade skärmbild (Google Maps), 1346 × 887 px.
# Färgkoden och spårningen: se fargkod.py.   Användning: python3 kouvola.py bild.png ut.json [kontroll.png]
# Färdriktning: medurs – från startlinjen österut längs norra rakan, söderut längs östra sidan, västerut längs södra rakan,
# runt sydvästra hårnålen, österut på mellanrakan, norrut och västerut runt innerslingan (lisälenkkin tar en genväg norr om
# den) och norrut uppför västra rakan till hörnet och målet.
import sys
from fargkod import run

LENGTH = 1060.0      # m: Tykkimäen rata
MAIN = [(491,245),(540,240),(600,236),(660,232),(720,228),(780,224),(840,220),(900,216),(950,214),(980,220),(995,245),(1005,275),
 (1015,305),(1035,340),(1060,380),(1090,420),(1120,460),(1150,500),(1185,540),(1220,575),(1255,610),(1280,650),(1295,700),(1298,750),(1290,790),
 (1265,820),(1230,838),(1180,845),(1120,848),(1060,846),(1000,842),(940,838),(880,834),(820,828),(760,820),(710,812),
 (670,800),(640,775),(625,745),(625,715),(640,697),(665,692),
 (710,694),(770,694),(830,692),(890,688),(935,680),(965,662),(990,635),(1005,600),(1015,560),(1018,520),(1010,490),
 (990,468),(960,455),(925,447),(890,445),(855,447),(820,455),(790,468),
 (765,485),(740,505),(715,530),(695,560),(675,590),(650,615),(620,630),(590,628),(568,612),(555,590),
 (548,560),(535,525),(515,490),(495,455),(478,420),(466,380),(460,340),(458,300),(462,270),(472,252)]
# lisälenkki: från innerslingans topp västerut norr om slingan och ner till västra rakan
JOKER = [(872,437),(840,415),(800,400),(760,392),(720,385),(695,380),(682,392),(672,420),(660,455),(645,485),(625,505),(600,518),(575,525),(556,532)]
EXIT = [(988,198),(990,160),(975,138),(930,125),(860,118),(780,112),(700,108),(620,108),(540,112),(470,122),(410,140),(360,165),(325,200),(305,235),(300,270),(300,310),(300,345)]
# startvägen: från depåns östra ände in i formationsfilen, norrut längs den till formationsrutan och österut upp på västra rakan bakom startrutorna
START = [(470,505),(452,478),(432,450),(410,420),(386,382),(364,344),(348,302),(352,268),(378,256),(410,254),(436,262),(452,276),(460,290)]
FINISH = (491, 245)
OFFICIAL = (345, 213)
DEPOT = dict(c=(250, 505), L=380, W=250, ang=0.0)
BOX = dict(a=(350, 255), b=(438, 255), w=62, label='LÄHTÖALUE')
POSTS = [('1', (780, 224), -12), ('2', (1005, 275), -12), ('3', (1150, 500), -12), ('4', (1298, 750), -12), ('5', (940, 838), -12), ('6', (625, 745), 12),
         ('7', (1015, 560), -12), ('8', (890, 445), -12), ('9', (620, 630), 12), ('P', (491, 245), -11)]
BUILDINGS = [('TOIMISTO / KATSASTUS', (172, 300), 14, 40, 4.0, [0.82, 0.8, 0.74, 1]), ('KIOSKI', (100, 210), 10, 8, 3.2, [0.6, 0.35, 0.3, 1])]
GRADE = 0.088       # Tykkimäki har 20 m höjdskillnad: backarna ligger där de är ritade men är brantare än på de andra banorna
run(dict(LENGTH=LENGTH, GRADE=GRADE, GREY=(128, 130, 133), MAIN=MAIN, JOKER=JOKER, EXIT=EXIT, START=START, FINISH=FINISH, OFFICIAL=OFFICIAL, DEPOT=DEPOT, BOX=BOX,
         POSTS=POSTS, BUILDINGS=BUILDINGS, START_SIDE=True, JSURF='auto', SMAX=40, WMIN=12, JSMAX=26, SURF_R=6, WCLIP=(10.5, 17.5)), sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
