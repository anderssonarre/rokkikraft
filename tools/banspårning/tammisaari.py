# Tammisaari – Grabbskogin Rata: spåras ur spelarens färgkodade skärmbild (Google Maps), 1025 × 890 px.
# Färgkoden och spårningen: se fargkod.py.   Användning: python3 tammisaari.py bild.png ut.json [kontroll.png]
# Färdriktning: moturs – från startlinjen (östra rakan) norrut, runt norra kurvan, västerut längs norra bågen i
# uppförsbacke, nedför västra sidan, sydost ner till södra hårnålen, nordväst uppför till spiralen: runt den yttre
# slingan (lisälenkkin går den inre hårnålen) och nedför S-kurvan tillbaka till målet.
import sys
from fargkod import run

LENGTH = 800.0       # m: Grabbskogin rata (ca 0,27 m/px)
MAIN = [(718,346),(712,318),(706,292),(696,268),(682,240),(664,208),(640,168),(612,135),(575,110),(530,90),(480,74),(430,66),(380,62),(326,62),(276,70),(226,86),(180,110),(145,140),(118,180),(100,222),(90,265),(85,305),(82,340),
 (80,372),(92,400),(127,420),(173,446),(215,472),(245,500),(262,535),(272,575),(285,612),(305,650),(330,690),(360,725),(395,758),(435,790),(475,815),(515,835),(550,840),(578,820),(590,785),(588,750),(572,712),
 (548,675),(525,640),(500,600),(475,562),(452,525),(430,490),(408,462),
 (378,445),(345,428),(310,408),(285,385),(270,355),(266,320),(272,290),(288,262),(312,242),(345,230),(380,226),(412,232),(436,250),
 (455,278),(472,310),(490,342),(512,375),(540,405),(575,428),(612,440),(645,432),(670,412),(688,390),(700,368)]
# lisälenkki: från spiralens nedre ände rakt upp i den inre hårnålen, runt toppen, ner och längs S-kurvans södra sida in före målkurvan
# lisälenkkin: mittlinjen som Arvid ritade med gult ovanpå kontrollbilden (11.12.2026) – in i spiralen, runt hårnålen och ut längs den nedre rännan
JOKER = [(420,453),(419,446),(417,439),(416,433),(414,426),(411,420),(408,414),(404,409),(400,404),(397,398),(394,392),(389,387),(385,381),(381,376),(376,371),(371,366),(367,361),(365,354),(360,349),(358,343),(357,336),(356,330),(358,323),(360,317),(365,312),(371,310),(378,310),(385,309),(391,310),(398,312),(403,317),(407,322),(411,328),(413,334),(416,340),(418,346),(420,352),(422,359),(425,364),(427,370),(429,376),(431,383),(434,389),(436,395),(440,400),(442,406),(445,412),(449,418),(453,423),(457,429),(461,434),(467,438),(473,441),(478,444),(484,448),(489,452),(495,455),(501,459),(507,462),(512,465),(518,468),(524,471),(530,474),(536,476),(542,478),(549,479),(556,481),(562,482),(568,484),(575,485),(582,486),(589,486),(596,486),(602,484),(607,479),(612,475),(618,471),(623,466)]
EXIT = [(628,126),(648,108),(682,95),(711,112),(733,150),(752,205),(770,245),(790,282),(812,298),(850,296)]   # norra kurvan → depåns norra ände
# startvägen: från depåns norra ände längs dess västra kant ner till tratten, in i formationsrutan, norrut genom den och snett upp
# på banan bakom startrutorna
START = [(878,282),(846,284),(818,302),(806,350),(806,410),(804,462),(790,474),(774,452),(762,425),(752,402),(728,404),(700,412),(670,419)]
FINISH = (718, 346)
OFFICIAL = (676, 72)
DEPOT = dict(c=(890, 430), L=260, W=150, ang=1.5708)   # gången längs depåns långsida (nord–syd), in- och utfart i norra änden
BOX = dict(a=(778, 452), b=(735, 354), w=40, label='LÄHTÖALUE')
POSTS = [('1', (640, 168), -12), ('2', (380, 62), 12), ('3', (118, 180), 12), ('4', (82, 340), 12), ('5', (262, 535), -12), ('6', (578, 820), -12),
         ('7', (452, 525), 12), ('P', (700, 368), -11), ('8', (270, 355), 12), ('9', (512, 375), -12)]
BUILDINGS = [('TUOMARISTO / KUULUTUS', (762, 62), 8, 8, 6.0, [0.78, 0.22, 0.16, 1]), ('TOIMISTO / KIOSKI', (866, 200), 6, 16, 3.2, [0.85, 0.85, 0.82, 1])]
run(dict(LENGTH=LENGTH, GREY=(128, 130, 133), MAIN=MAIN, JOKER=JOKER, EXIT=EXIT, START=START, FINISH=FINISH, OFFICIAL=OFFICIAL, DEPOT=DEPOT, BOX=BOX,
         POSTS=POSTS, BUILDINGS=BUILDINGS, START_SIDE=True, JFIXED=True, SMAX=30, WMIN=10, JSMAX=22, SURF_R=5, WCLIP=(9.5, 15.5)), sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
