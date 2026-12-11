# Akaa (Akaan moottorirata): spåras ur spelarens färgkodade skärmbild (Google Maps), 1000 × 887 px.
# Färgkoden och spårningen: se fargkod.py.   Användning: python3 akaa.py bild.png ut.json [kontroll.png]
# Färdriktning: från nordvästra hörnet söderut nedför västra rakan (svag uppförsbacke), sydost längs yttre benet (nerför) till
# östra vändningen, nordväst längs inre benet (uppför), runt innerslingan (lisälenkkin går innanför dess östra del), ut i
# "fingret" mot öster och tillbaka, runt norra öglan och västerut längs övre grenen till hörnet.
# Startlinjen: den rosa markeringen ligger vid formationsrutans mynning i hörnet. Spelets startrutor står alltid på banan
# bakom startlinjen, så linjen ligger strax nedanför hörnet på västra rakan: bilarna rullar ur formationsrutan söderut
# ner till startrutorna (som i den gamla versionen av banan).
import sys
from fargkod import run

LENGTH = 1000.0      # m: Akaan rata (ca 0,39 m/px)
MAIN = [(391,385),(394,425),(398,465),(410,500),(428,535),(450,568),(478,600),(510,628),(548,654),(590,678),(635,700),(682,718),(730,735),(780,750),(830,764),(875,776),(905,775),(922,760),(925,735),(910,712),
 (880,700),(840,686),(795,666),(745,645),(695,622),(645,598),(600,575),(562,553),(538,528),(525,495),(524,460),(535,428),(560,410),(595,402),(630,408),(658,425),
 (682,452),(708,480),(735,508),(762,532),(792,552),(822,568),(848,578),(862,566),(858,540),(842,515),(815,490),(790,462),(765,432),(740,402),(712,370),(686,338),(660,310),(636,286),(610,272),(580,272),
 (552,285),(526,305),(500,322),(470,335),(440,342),(415,342),(400,350),(393,365)]
JOKER = [(670,458),(667,490),(667,522),(672,548),(690,566),(718,574),(745,572),(766,562)]
EXIT = [(385,418),(360,424),(330,426),(298,418),(274,402),(262,378),(258,352),(258,335),(262,312),(272,292)]   # västra rakan → depåns södra kant
# startvägen: från depåns östra ände in i formationsrutan, söderut genom den och ut på västra rakan bakom startrutorna
START = [(432,165),(428,200),(420,240),(412,278),(405,305),(399,330),(395,348)]
FINISH = (391, 385)
OFFICIAL = (257, 330)
DEPOT = dict(c=(215, 195), L=380, W=190, ang=-0.15)
BOX = dict(a=(420, 165), b=(402, 312), w=50, label='LÄHTÖALUE')
POSTS = [('1', (398, 465), -12), ('2', (548, 654), -12), ('3', (905, 775), -12), ('4', (695, 622), 12), ('5', (524, 460), 12), ('6', (630, 408), 12),
         ('7', (848, 578), -12), ('8', (712, 370), 12), ('9', (580, 272), -12), ('P', (391, 385), -11)]
BUILDINGS = [('TOIMISTO / KATSASTUS', (330, 362), 10, 14, 3.6, [0.82, 0.8, 0.74, 1]), ('KIOSKI', (196, 330), 8, 6, 3.0, [0.9, 0.88, 0.82, 1])]
run(dict(LENGTH=LENGTH, GREY=(128, 130, 133), MAIN=MAIN, JOKER=JOKER, EXIT=EXIT, START=START, FINISH=FINISH, OFFICIAL=OFFICIAL, DEPOT=DEPOT, BOX=BOX,
         POSTS=POSTS, BUILDINGS=BUILDINGS, SMAX=30, WMIN=10, JSMAX=22, SURF_R=5, WCLIP=(9.5, 15.5)), sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
