# Hyvinkää Vauhtipuisto (Rata D): spåras ur spelarens färgkodade skärmbild (Google Maps), 1670 × 892 px.
# Färgkoden och spårningen: se fargkod.py.   Användning: python3 hyvinkaa.py bild.png ut.json [kontroll.png]
# Färdriktning: moturs – från startlinjen nordväst uppför asfaltdiagonalen, väster längs norra rakan, söderut längs
# västra sidan, österut längs södra kanten, norrut genom innerslingan (lisälenkkin går runt norr om dess topp),
# sydost nedför innerdiagonalen, runt östra hårnålen och nordväst tillbaka till målet.
import sys
from fargkod import run

LENGTH = 1450.0      # m: Hyvinkään Vauhtipuisto Rata D (skalan räknas fram ur den; ca 0,49 m/px)
GRADE = 0.045        # "svag" backe: 4,5 % lutning
# grova punkter längs mittlinjen (px) i färdriktningen, från startlinjen; förfinas mellan de röda kanterna nedan
MAIN = [(659,381),(620,350),(580,318),(540,285),(500,250),(468,220),(445,198),(425,186),
 (390,185),(360,190),(320,197),(285,205),(250,214),(210,225),(170,240),(140,252),
 (122,268),(116,295),(117,345),(128,378),(150,395),
 (190,410),(235,430),(275,447),(310,465),(332,482),
 (345,515),(355,555),(365,595),
 (368,640),(373,690),(385,740),(405,772),(435,795),(470,815),(510,830),
 (550,833),(580,822),(598,800),(602,770),(593,745),(575,725),
 (548,700),(520,672),(495,645),(470,612),(452,575),(440,540),(432,505),(430,475),
 (438,448),(460,428),(495,416),(530,423),(552,440),
 (575,465),(610,495),(650,525),(690,555),(730,595),(765,640),
 (790,670),(830,688),(875,688),(905,672),(920,640),(920,600),(905,565),(880,538),
 (845,515),(800,485),(760,458),(720,432),(690,408)]
JOKER = [(428,470),(410,440),(392,400),(386,360),(392,325),(410,300),(435,290),(462,295),(488,310),(510,335),(530,365),(545,395),(556,425)]
EXIT = [(497,195),(497,172),(512,164),(560,164),(605,167),(640,182),(680,208),(720,236),(760,265),(800,295),(840,325),(880,355),(910,380),(922,410),(926,445)]   # sista biten ner längs depåns västra kant till infarten
# startvägen: från depåns västra kant genom formationsområdets remsa in i rutan och snett upp på banan bakom startrutorna
START = [(905,448),(870,441),(835,431),(800,421),(768,413),(742,409),(722,409),(706,411)]
FINISH = (659, 381)
OFFICIAL = (622, 152)                                    # lila
DEPOT = dict(c=(1092, 462), L=330, W=170, ang=0.0)       # brun: planen med depåplatserna (rektangel, px)
BOX = dict(a=(746, 408), b=(674, 368), w=30)             # grön ruta vid banan (asfalterad formationsyta): från sydost till mållinjen, bredd px


POSTS = [('1', (452, 205), 13), ('2', (250, 214), 12), ('3', (118, 330), -13), ('4', (300, 462), -12), ('5', (372, 690), -12), ('6', (598, 800), 13),
         ('7', (452, 575), 12), ('P', (720, 432), 13), ('8', (920, 610), 13), ('9', (690, 555), 12)]
BUILDINGS = [('KATSASTUS / TOIMISTO', (926, 338), 22, 20, 4.2, [0.82, 0.8, 0.74, 1]), ('HYVINKÄÄN MOOTTORIKERHO', (942, 262), 14, 30, 4.0, [0.72, 0.7, 0.66, 1]),
             ('VARIKKO', (760, 352), 10, 14, 3.2, [0.72, 0.7, 0.66, 1])]
BOX['label'] = 'LÄHTÖALUE'
run(dict(LENGTH=LENGTH, GRADE=GRADE, MAIN=MAIN, JOKER=JOKER, EXIT=EXIT, START=START, FINISH=FINISH, OFFICIAL=OFFICIAL, DEPOT=DEPOT, BOX=BOX,
         POSTS=POSTS, BUILDINGS=BUILDINGS, CROP=(60, 120, 1290, 870)), sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
