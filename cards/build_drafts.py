# Builds cards/danrawo-cards-draft.csv: draft Paríẹ̀ and Kájúẹ̀ cards for a native
# speaker to check. Nothing here reaches reporters until an admin uploads rows marked
# Checked = yes on the Cards page (/cards).
#
#   python3 cards/build_drafts.py
#
# "Confidence" is the drafter's own note: "sure" = a well-known saying, still check tone
# marks; "check wording" = real, but the exact wording or split needs a native speaker.
import csv, os, random

SURE, CHECK = "sure", "check wording"

# ---------- Paríẹ̀: reporter reads the first half, respondent finishes it ----------
P = [
 ("Àgbà kì í wà lọ́jà…", "…kí orí ọmọ tuntun wọ́", SURE),
 ("Ilé ọba tó jó…", "…ẹwà ló bù kún un", SURE),
 ("Bí ọmọdé bá mọ ọwọ́ wẹ̀…", "…á bá àgbà jẹun", SURE),
 ("Ọ̀rọ̀ púpọ̀…", "…kò kún agbọ̀n", SURE),
 ("Ilé là ń wò…", "…ká tó sọ ọmọ lórúkọ", SURE),
 ("Ọ̀nà kan…", "…ò wọjà", SURE),
 ("Ìgbà kan ń lọ…", "…ìgbà kan ń bọ̀", SURE),
 ("Ọmọ tí a kò kọ́…", "…ni yóò gbé ilé tí a kọ́ tà", SURE),
 ("Ìkòkò tí yóò jẹ ata…", "…ìdí rẹ̀ á gbóná", SURE),
 ("Igi gogoro má gùn mí lójú…", "…àtòkèèrè la ti ń wò ó", SURE),
 ("Ohun tí àgbà rí lórí ìjókòó…", "…ọmọdé gun igi kò lè rí i", SURE),
 ("Bí ọmọdé bá ṣubú, á wo iwájú…", "…bí àgbà bá ṣubú, á wo ẹ̀yìn", SURE),
 ("Àìsàn la ń wò…", "…a kì í wo ikú", SURE),
 ("Ẹyin lọ̀rọ̀…", "…bó bá bọ́, fífọ́ ní ń fọ́", SURE),
 ("Ọ̀bẹ kì í mú títí…", "…kó gbẹ́ èèkù ara rẹ̀", SURE),
 ("Ìwà rere…", "…lẹ̀ṣọ́ ènìyàn", SURE),
 ("Ọwọ́ ọmọdé kò tó pẹpẹ…", "…tàgbàlagbà kò wọ akèrègbè", SURE),
 ("Àjò kò lè dà…", "…bí ilé", SURE),
 ("Agbójúlógún…", "…fi ara rẹ̀ fóṣì ta", SURE),
 ("Ẹni tó jìn sí kòtò…", "…kọ́ ẹlẹ́yìn lọ́gbọ́n", SURE),
 ("Ẹni tí ó bá fẹ́ jẹ oyin inú àpáta…", "…kò ní wo ẹnu àáké", SURE),
 ("Ìràwọ̀ kò lè…", "…mọ́lẹ̀ bí òṣùpá", CHECK),
 ("Ajá tó máa sọnù…", "…kì í gbọ́ fèrè ọdẹ", SURE),
 ("Ìyá ni wúrà…", "…baba ni jígí", SURE),
 ("Kò sí ohun tí ó ní ìbẹ̀rẹ̀…", "…tí kò ní òpin", SURE),
 ("Bí a ti ń ṣe ní ilé wa…", "…èèwọ̀ ibòmíràn", SURE),
 ("Ẹnu ni ẹja…", "…fi ń kó bá ara rẹ̀", SURE),
 ("Ohun tí a kò ní jẹ…", "…a kì í fi runmú", SURE),
 ("Àgùntàn tó bá ń bá ajá rìn…", "…á jẹ ìgbẹ́", SURE),
 ("Bí a bá rán ni níṣẹ́ ẹrú…", "…a fi tọmọ jẹ́ ẹ", SURE),
 ("Odò tí ó bá gbàgbé orísun rẹ̀…", "…á gbẹ", SURE),
 ("Bí kò bá nídìí…", "…obìnrin kì í jẹ́ Kúmólú", SURE),
 ("Àjèjì ọwọ́ kan…", "…kò gbẹ́rù dórí", SURE),
 ("Àgbájọ ọwọ́…", "…la fi ń sọ̀yà", SURE),
 ("Ẹni tó bá ṣe ohun tí ẹnìkan ò ṣe rí…", "…yóò rí ohun tí ẹnìkan ò rí rí", SURE),
 ("Eégún ńlá…", "…ní ń kẹ́yìn igbálẹ̀", SURE),
 ("Àtẹ́lẹwọ́ ẹni…", "…kì í tan ni jẹ", SURE),
 ("Bí ọmọ kò bá jọ ṣòkòtò…", "…á jọ kíjìpá", SURE),
 ("Ìwọ̀n eku…", "…ni ìwọ̀n ìtẹ́", SURE),
 ("Ọbẹ̀ tí baálé ilé kì í jẹ…", "…ìyálé ilé kì í sè é", SURE),
 ("Ìbí kò jùbí…", "…bí a ti bí ẹrú la bí ọmọ", SURE),
 ("Ojú…", "…lalákàn fi ń ṣọ́rí", SURE),
 ("Bí ọmọdé bá láṣọ bí àgbà…", "…kò lè ní àkísà bí àgbà", SURE),
 ("Ọmọdé gbọ́n, àgbà gbọ́n…", "…la fi dá Ilé-Ifẹ̀", SURE),
 ("Ìgbà ò lọ bí òréré…", "…ayé ò lọ bí ọ̀pá ìbọn", SURE),
 ("Ilá tó ga ju olóko lọ…", "…kíká la ó ká a", SURE),
 ("Ojú olójú…", "…kò jọ ojú ẹni", SURE),
 ("Kàkà kí ewé àgbọn rọ̀…", "…pípele ló ń pele sí i", SURE),
 ("Bí ẹnu bá jẹ…", "…ojú á tì", SURE),
 ("Ohun tí a ń wá lọ sí Sókótó…", "…ó wà ní ṣòkòtò", SURE),
 ("A kì í fi ọwọ́ òsì…", "…júwe ilé bàbá ẹni", SURE),
 ("Àpọ́nlé kò sí…", "…fún ọba tí kò ní ìlú", SURE),
 ("Ìpàkọ́ onípàkọ́ là ń rí…", "…ẹnìkan kì í rí tirẹ̀", SURE),
 ("Ìtàkùn tí ó ní kí erin má gbà á…", "…tòun terin ní ń lọ", SURE),
 ("Adìyẹ bà lókùn…", "…ara ò rọ adìyẹ, ara ò rọ okùn", SURE),
 ("Ẹyẹ tí ó bá fi ara wé igún…", "…á pá lórí", SURE),
 ("Ibi tí kò sí òfin…", "…kò sí ẹ̀ṣẹ̀", CHECK),
 ("Sùúrù…", "…ni baba ìwà", SURE),
 ("Ewé tó bá pẹ́ lára ọṣẹ…", "…á di ọṣẹ", SURE),
 ("Omi tí a dà sílẹ̀…", "…kò ṣe é kó", SURE),
 ("Aláǹgbá tó bá ṣubú láti orí ìrókò…", "…ó ní bí ẹnìkan ò yìn òun, òun á yin ara òun", SURE),
 ("Ẹni tó ń béèrè ọ̀nà…", "…kì í ṣìnà", SURE),
 ("Gbogbo aláǹgbá ló da ikùn délẹ̀…", "…a ò mọ èyí tí inú ń run", SURE),
 ("Ibi tí ìgbín bá ń lọ…", "…ìkarahun rẹ̀ á tẹ̀lé e", CHECK),
 ("Ilé tí a fi itọ́ mọ…", "…ìrì ni yóò wó o", SURE),
 ("Iṣẹ́…", "…ni òògùn ìṣẹ́", SURE),
 ("Igi tí a fẹ̀yìn tì tí kò gbà wá dúró…", "…bí ó bá wó lù wá, kò lè pa wá", SURE),
 ("Bí iná kò bá tán lórí…", "…ẹ̀jẹ̀ kì í tán léèékán", SURE),
 ("Ọmọ ẹni kì í burú títí…", "…ká fi ìlẹ̀kẹ̀ sídìí ọmọ ẹlòmíràn", SURE),
 ("Ọmọ tí yóò jẹ àṣàmú…", "…kékeré ni yóò ti máa ṣẹnu ṣámúṣámú", SURE),
 ("Ọmọdé tí ó ní ìyá òun kò ní sùn…", "…òun náà kò ní fojú kan oorun", SURE),
 ("Àgbà ò sí nílùú, ìlú bàjẹ́…", "…baálé ilé kú, ilé di ahoro", SURE),
 ("Àìsí ológbò…", "…ilé dilé eku", SURE),
 ("Ọwọ́ ẹni…", "…la fi ń tún ìwà ara ẹni ṣe", SURE),
 ("A kì í fi ẹ̀jẹ̀ sínú…", "…tu itọ́ funfun jáde", SURE),
 ("Àìgbọ́fá la ń wo ilẹ̀…", "…ifá kan ò sí ní pẹpẹ", CHECK),
 ("Ìjà…", "…ò dọlà", SURE),
 ("Ìfura…", "…lòògùn àgbà", SURE),
 ("Ọbẹ̀ tó dùn…", "…owó ló pa á", SURE),
 ("Díẹ̀díẹ̀…", "…ni imú ẹlẹ́dẹ̀ ń wọgbà", SURE),
 ("Kékeré la ti ń pẹ̀ka ìrókò…", "…bó bá dàgbà tán, apá ò ní ká a", CHECK),
 ("Igi kan…", "…kì í dágbó ṣe", SURE),
 ("Ohun tí ó bá wà lẹ́yìn ọ̀fà…", "…ó ju ọ̀kọ̀ lọ", SURE),
 ("Bí ikú ilé ò bá pa ni…", "…tòde kò lè pa ni", SURE),
 ("Ọgbọ́n kò…", "…pin sí ọ̀dọ̀ ẹnìkan", CHECK),
 ("Bí ẹ̀mí bá wà…", "…ìrètí ń bẹ", CHECK),
 ("Ọmọ ejò…", "…ejò ni", CHECK),
 ("Ìwà…", "…lẹwà", CHECK),
 ("Ohun tí a gbìn…", "…la ó ká", CHECK),
 ("A kì í wá ẹni…", "…tí kò sọnù", CHECK),
 ("A kì í torí ikú…", "…ká má bí ọmọ", CHECK),
 ("Ẹni tó gbin ẹ̀gún sílẹ̀…", "…kò gbọdọ̀ fẹsẹ̀ lásán rìn", SURE),
 ("Ẹni tí ó ju òkò sí ọjà…", "…ará ilé rẹ̀ ló bà", SURE),
 ("Ọwọ́ ọ̀tún wẹ ti òsì, ti òsì wẹ ti ọ̀tún…", "…ni ọwọ́ fi ń mọ́", SURE),
 ("Bí o bá dé ìlú àwọn afọ́jú…", "…ojú kan ni wàá dì", CHECK),
 ("Adìyẹ funfun…", "…kò mọ ara rẹ̀ lágbà", SURE),
 ("Ọmọ adìyẹ tí ó bá jìnnà sí ìyá rẹ̀…", "…àwòdì ní yóò gbé e", CHECK),
 ("Ajá kì í rorò…", "…kó ṣọ́ ojúlé méjì", SURE),
 ("Àdán dorí kọdò…", "…ó ń wo ìṣe ẹyẹ", SURE),
 ("Kòkòrò tí ń jẹ ẹ̀fọ́…", "…ara ẹ̀fọ́ ló wà", SURE),
 ("Ojú ọ̀run tó ẹyẹ…", "…fò láì fara kanra", SURE),
 ("Ẹṣin iwájú…", "…ni ti ẹ̀yìn ń wò sáré", SURE),
 ("A kì í pa ejò…", "…lọ́nà ìdajì", CHECK),
 ("Ebi kì í wọnú…", "…kí ọ̀rọ̀ míì wọ̀ ọ́", SURE),
 ("Orí bíbẹ́…", "…kì í ṣe oògùn orí fífọ́", SURE),
 ("Bí ìlù bá yí padà…", "…ijó á yí padà", CHECK),
 ("Ohun gbogbo…", "…ló ní ìgbà rẹ̀", CHECK),
 ("Ìyà ńlá…", "…ní ń gbẹ̀yìn ọ̀lẹ", CHECK),
 ("Ẹni tí ìyá rẹ̀ kò kọ́…", "…ayé ni yóò kọ́ ọ", CHECK),
]
# Only sayings the drafter knows to be real are listed; "check wording" ones may need their wording or split fixed.

# ---------- Kájúẹ̀: three questions, get two right ----------
# (english, yoruba) pairs by topic. Each becomes "How do you say X in Yoruba?" and,
# for some topics, "What does Y mean?". Difficulty: 1 easy, 2 medium, 3 harder.
TOPICS = {
 "numbers": (1, [("one","ọ̀kan"),("two","èjì"),("three","ẹ̀ta"),("four","ẹ̀rin"),("five","àrún"),("six","ẹ̀fà"),("seven","èje"),("eight","ẹ̀jọ"),("nine","ẹ̀sán"),("ten","ẹ̀wá")]),
 "numbers2": (2, [("eleven","ọ̀kanlá"),("twelve","èjìlá"),("thirteen","ẹ̀tàlá"),("fourteen","ẹ̀rìnlá"),("fifteen","àrúndínlógún"),("sixteen","ẹ̀rìndínlógún"),("seventeen","ẹ̀tàdínlógún"),("eighteen","èjìdínlógún"),("nineteen","ọ̀kàndínlógún"),("twenty","ogún"),("thirty","ọgbọ̀n"),("forty","ogójì")]),
 "numbers3": (3, [("fifty","àádọ́ta"),("sixty","ọgọ́ta"),("seventy","àádọ́rin"),("eighty","ọgọ́rin"),("ninety","àádọ́rùn-ún"),("one hundred","ọgọ́rùn-ún"),("two hundred","igba"),("four hundred","irinwó"),("one thousand","ẹgbẹ̀rún"),("twenty-one","ọ̀kànlélógún"),("twenty-five","àrúndínlọ́gbọ̀n")]),
 "days": (1, [("Sunday","Àìkú"),("Monday","Ajé"),("Tuesday","Ìṣẹ́gun"),("Wednesday","Ọjọ́rú"),("Thursday","Ọjọ́bọ̀"),("Friday","Ẹtì"),("Saturday","Àbámẹ́ta")]),
 "months": (3, [("January","Ṣẹ́rẹ́"),("February","Èrèlè"),("March","Ẹrẹ̀nà"),("April","Igbe"),("May","Èbìbí"),("June","Okúdù"),("July","Agẹmọ"),("August","Ògún"),("September","Owéwè"),("October","Ọ̀wàrà"),("November","Bélú"),("December","Ọ̀pẹ")]),
 "body": (1, [("head","orí"),("eye","ojú"),("ear","etí"),("nose","imú"),("mouth","ẹnu"),("tooth","eyín"),("tongue","ahọ́n"),("hand","ọwọ́"),("leg","ẹsẹ̀"),("belly","ikùn"),("back","ẹ̀yìn"),("neck","ọrùn"),("hair","irun"),("chest","àyà")]),
 "body2": (2, [("knee","orúnkún"),("finger","ìka"),("fingernail","èékánná"),("heart","ọkàn"),("blood","ẹ̀jẹ̀"),("bone","egungun"),("skin","awọ ara"),("forehead","iwájú orí"),("chin","àgbọ̀n"),("shoulder","èjìká"),("cheek","ẹ̀rẹ̀kẹ́"),("lip","ètè"),("thigh","itan"),("navel","ìdodo")]),
 "animals": (1, [("dog","ajá"),("cat","ológbò"),("goat","ewúrẹ́"),("sheep","àgùntàn"),("cow","màlúù"),("horse","ẹṣin"),("chicken","adìyẹ"),("fish","ẹja"),("snake","ejò"),("rat","eku"),("bird","ẹyẹ"),("pig","ẹlẹ́dẹ̀")]),
 "animals2": (2, [("lion","kìnìún"),("elephant","erin"),("tortoise","ìjàpá"),("monkey","ọ̀bọ"),("snail","ìgbín"),("frog","ọ̀pọ̀lọ́"),("leopard","ẹkùn"),("crocodile","ọ̀nì"),("vulture","igún"),("lizard","aláǹgbá"),("bat","àdán"),("ant","èèrà"),("mosquito","ẹ̀fọn"),("cockerel","àkùkọ")]),
 "animals3": (3, [("dove","àdàbà"),("pigeon","ẹyẹlé"),("duck","pẹ́pẹ́yẹ"),("guinea fowl","awó"),("hyena","ìkookò"),("buffalo","ẹfọ̀n"),("antelope","ẹtu"),("parrot","odíderé"),("hawk","àwòdì"),("squirrel","ọ̀kẹ́rẹ́"),("camel","ràkúnmí"),("scorpion","àkekèé"),("crab","alákàn"),("bee","kòkòrò oyin")]),
 "colours": (2, [("red","pupa"),("white","funfun"),("black","dúdú"),("green","àwọ̀ ewé"),("blue","àwọ̀ aró"),("yellow","àwọ̀ ìyeyè / pupa rúsúrúsú")]),
 "family": (1, [("mother","ìyá"),("father","bàbá"),("child","ọmọ"),("husband","ọkọ"),("wife","ìyàwó")]),
 "family2": (2, [("older brother or sister","ẹ̀gbọ́n"),("younger brother or sister","àbúrò"),("grandmother","ìyá àgbà / ìyá ìyá"),("grandfather","bàbá àgbà"),("twins","ìbejì"),("in-law","àna"),("orphan","ọmọ òrukàn")]),
 "food": (1, [("yam","iṣu"),("pounded yam","iyán"),("beans","ẹ̀wà"),("rice","ìrẹsì"),("water","omi"),("pepper","ata"),("salt","iyọ̀"),("meat","ẹran"),("egg","ẹyin"),("soup","ọbẹ̀")]),
 "food2": (2, [("palm oil","epo pupa"),("bean cake (fried)","àkàrà"),("steamed bean pudding","mọ́ínmọ́ín"),("maize / corn","àgbàdo"),("honey","oyin"),("plantain","ọ̀gẹ̀dẹ̀ àgbagbà"),("okra","ilá"),("cassava","ẹ̀gẹ́"),("kola nut","obì"),("bitter kola","orógbó"),("orange","ọsàn"),("coconut","àgbọn"),("groundnut","ẹ̀pà"),("palm wine","ẹmu"),("pap / cornmeal porridge","ẹ̀kọ / ògì"),("yam flour meal","àmàlà"),("onion","àlùbọ́sà")]),
 "home": (1, [("house","ilé"),("door","ilẹ̀kùn"),("chair","àga"),("pot","ìkòkò"),("broom","ìgbálẹ̀"),("mat","ẹní"),("knife","ọ̀bẹ"),("money","owó"),("market","ọjà"),("farm","oko"),("road","ọ̀nà"),("car","ọkọ̀"),("book","ìwé"),("cloth","aṣọ"),("shoe","bàtà")]),
 "home2": (2, [("window","fèrèsé"),("bed","ibùsùn"),("cutlass","àdá"),("hoe","ọkọ́"),("school","ilé-ìwé"),("mosque","mọ́sálásí"),("church","ṣọ́ọ̀ṣì"),("calabash","igbá"),("mortar","odó"),("pestle","ọmọ odó"),("cap","fìlà"),("drum","ìlù"),("hospital","ilé ìwòsàn"),("needle","abẹ́rẹ́")]),
 "nature": (1, [("fire","iná"),("rain","òjò"),("sun","oòrùn"),("moon","òṣùpá"),("star","ìràwọ̀"),("river","odò"),("tree","igi"),("leaf","ewé"),("stone","òkúta"),("day","ọjọ́"),("night","òru / alẹ́"),("morning","òwúrọ̀")]),
 "nature2": (2, [("sea","òkun"),("sand","iyanrìn"),("wind","afẹ́fẹ́"),("sky","ojú ọ̀run"),("today","òní"),("tomorrow","ọ̀la"),("yesterday","àná"),("year","ọdún"),("week","ọ̀sẹ̀"),("month","oṣù"),("mountain / hill","òkè"),("forest","igbó")]),
 "clothes": (2, [("the big flowing gown men wear","agbádá"),("the women's head tie","gèlè"),("the wrapper women tie","ìró"),("the loose top worn with ìró or ṣòkòtò","bùbá"),("trousers","ṣòkòtò"),("hand-woven cloth for special occasions","aṣọ òkè"),("indigo tie-dye cloth","àdìrẹ")]),
}
GREETINGS = [  # (question, answer, difficulty)
 ("How do you greet an elder in the morning?", "Ẹ káàárọ̀", 1),
 ("How do you greet an elder in the afternoon?", "Ẹ káàsán", 1),
 ("How do you greet an elder in the evening?", "Ẹ káalẹ́", 1),
 ("How do you say 'welcome' to an elder?", "Ẹ káàbọ̀", 1),
 ("How do you say 'thank you' to an elder?", "Ẹ ṣé / Ẹ ṣéun", 1),
 ("How do you say 'goodbye' / 'see you later'?", "Ó dàbọ̀", 1),
 ("How do you say 'good night' (sleep well)?", "Ó dàárọ̀", 2),
 ("How do you greet someone who is working?", "Ẹ kú iṣẹ́", 1),
 ("How do you greet someone during the rains?", "Ẹ kú òjò", 2),
 ("How do you greet someone in the harmattan?", "Ẹ kú ọyẹ́", 3),
 ("How do you greet someone in the hot season?", "Ẹ kú ooru", 2),
 ("How do you greet someone at festival time?", "Ẹ kú ọdún", 2),
 ("How do you greet a trader at their stall?", "Ẹ kú ọjà / Ọjà á tà", 2),
 ("How do you say 'sorry' (sympathy)?", "Pẹ̀lẹ́ / Ẹ pẹ̀lẹ́", 1),
 ("How do you say 'well done' to an elder?", "Ẹ kú iṣẹ́ / Ẹ kú àṣeyọrí", 2),
 ("How do you greet someone sitting down?", "Ẹ kú ìjókòó", 2),
 ("How do you greet someone who has just come back from a trip?", "Ẹ kú ìrìn àjò / Ẹ káàbọ̀", 2),
 ("How do you greet a new mother?", "Ẹ kú ewu ọmọ", 3),
 ("How do you greet someone whose relative has died?", "Ẹ kú ìfaradà / Ẹ kú àdúrà", 3),
 ("What do you call the respectful bow a man makes to greet an elder?", "ìdọ̀bálẹ̀ (prostrating)", 2),
 ("What do you call the respectful kneel a woman makes to greet an elder?", "ìkúnlẹ̀ (kneeling)", 2),
]
NAMES = [  # (name, meaning) — "What does the name X mean?"
 ("Olúwaṣeun","God has done it / thanks be to God"),("Ayọ̀délé","joy has come home"),("Olúwafẹ́mi","God loves me"),
 ("Adéwálé","the crown has come home"),("Ọlálékan","wealth/honour has increased by one"),("Oyèyẹmí","the title suits me"),
 ("Ìfẹ́olúwa","God's love"),("Ọmọ́táyọ̀","a child is worth joy"),("Àdùnní","sweet to have"),("Mojísọ́lá","I woke into wealth"),
 ("Babátúndé","father has returned"),("Yétúndé","mother has returned"),("Ìyábọ̀dé","mother has come back"),
 ("Ìbùkún","blessing"),("Ayọ̀","joy"),("Ọmọ́lọlá","a child is wealth"),("Olúwatóyìn","God is worthy of praise"),
 ("Ìyanu","wonder / miracle"),("Tèmitọ́pẹ́","mine is worthy of thanks"),("Ọláwálé","wealth has come home"),
 ("Adébáyọ̀","the crown meets joy"),("Olúwadámilọ́lá","God has honoured me / made me rich"),("Oluwakẹ́mi","God cares for me"),
 ("Olúwaṣẹ̀gun","God has conquered / won"),("Ìfẹ́olúwa","God's love"),("Ọlámídé","my wealth has arrived"),
 ("Ọmọ́wùmí","I desire a child"),("Ìrètí","hope"),("Àánúolúwa","God's mercy"),("Ọ̀rẹ̀olúwa","God's gift"),
]
BORN = [  # names given by how a child was born (oríkì àmútọ̀runwá)
 ("What name is given to the first-born twin?", "Táíwò (Táyé)", 2),
 ("What name is given to the second-born twin?", "Kẹ́hìndé", 2),
 ("What name is given to the child born after twins?", "Ìdòwú", 3),
 ("What name is given to a child born feet first?", "Ìgè", 3),
 ("What name is given to a boy born with the cord round his neck?", "Òjó", 3),
 ("What name is given to a girl born with the cord round her neck?", "Àìná", 3),
 ("What name is given to a child born face down?", "Àjàyí", 3),
 ("What name is given to a child born with curly hair?", "Dàda", 3),
 ("What name is given to a child born after the father died?", "Bàbárímisá / Ìgbàtí-ò-wó?", 3),
]
CULTURE = [  # (question, answer, difficulty)
 ("The Ọọ̀ni is the king of which town?", "Ilé-Ifẹ̀", 2),
 ("The Aláàfin is the king of which town?", "Ọ̀yọ́", 2),
 ("The Àlàkẹ́ is the king of which people / town?", "Ẹ̀gbá (Abẹ́òkúta)", 3),
 ("The Awùjalẹ̀ is the king of which town?", "Ìjẹ̀bú-Òde", 3),
 ("The Olúbàdàn is the king of which city?", "Ìbàdàn", 2),
 ("The Ataọ́ja is the king of which town?", "Òṣogbo", 3),
 ("The Déjì is the king of which town?", "Àkúrẹ́", 3),
 ("The Ọwá Obòkun is the king of which town?", "Iléṣà (Ìjẹ̀ṣà)", 3),
 ("What is the Yoruba name for Lagos?", "Èkó", 1),
 ("Which town holds the Ọ̀ṣun festival in its sacred grove?", "Òṣogbo", 2),
 ("What is the hourglass 'talking drum' called?", "dùndún / gángan", 2),
 ("What is the Yoruba word for 'king'?", "ọba", 1),
 ("What is the Yoruba word for 'town'?", "ìlú", 1),
 ("What is the Yoruba word for 'proverb'?", "òwe", 2),
 ("What is the Yoruba word for 'story / folktale'?", "ìtàn / àlọ́", 2),
 ("What is the Yoruba word for 'riddle'?", "àlọ́ àpagbè (àlọ́)", 3),
 ("What is the Yoruba word for 'language'?", "èdè", 2),
 ("What is the Yoruba word for 'friend'?", "ọ̀rẹ́", 1),
 ("What is the Yoruba word for 'love'?", "ìfẹ́", 1),
 ("What is the Yoruba word for 'peace'?", "àlàáfíà", 2),
 ("What is the Yoruba word for 'patience'?", "sùúrù", 2),
 ("What is the Yoruba word for 'character / behaviour'?", "ìwà", 2),
 ("What is the Yoruba word for 'wisdom'?", "ọgbọ́n", 2),
 ("What is the Yoruba word for 'truth'?", "òtítọ́", 2),
 ("What is the Yoruba word for 'work'?", "iṣẹ́", 1),
 ("What is the Yoruba word for 'joy'?", "ayọ̀", 1),
 ("Which twin is regarded as the elder, Táíwò or Kẹ́hìndé?", "Kẹ́hìndé", 3),
 ("What do the Yoruba call the praise poetry recited for a person or family?", "oríkì", 2),
]
# Short "finish it" questions for Kájúẹ̀ (different sayings from the Paríẹ̀ list above).
FINISH = [
 ("Finish: Ìgbà kan ń lọ…", "…ìgbà kan ń bọ̀", 1),
 ("Finish: Ọ̀nà kan…", "…ò wọjà", 1),
 ("Finish: Àgbájọ ọwọ́…", "…la fi ń sọ̀yà", 2),
 ("Finish: Ìyá ni wúrà…", "…baba ni jígí", 2),
 ("Finish: Sùúrù…", "…ni baba ìwà", 2),
 ("Finish: Iṣẹ́…", "…ni òògùn ìṣẹ́", 2),
 ("Finish: Ìjà…", "…ò dọlà", 2),
 ("Finish: Ojú…", "…lalákàn fi ń ṣọ́rí", 3),
 ("Finish: Ìfura…", "…lòògùn àgbà", 3),
 ("Finish: Igi kan…", "…kì í dágbó ṣe", 3),
]
CHECK_TOPICS = {"numbers3", "months", "animals3", "colours"}  # most likely to need correcting

def questions():
    out = []  # (topic, difficulty, q, a, confidence)
    for topic, (d, pairs) in TOPICS.items():
        conf = CHECK if topic in CHECK_TOPICS else SURE
        for en, yo in pairs:
            if topic == "clothes":
                out.append((topic, d, f"What do you call {en}?", yo, conf)); continue
            out.append((topic, d, f"How do you say '{en}' in Yoruba?", yo, conf))
            if not topic.startswith(("numbers", "months", "days")):
                first = yo.split(" / ")[0]
                out.append((topic + "-r", min(3, d + 1), f"What does '{first}' mean?", en, conf))
            elif topic == "days":
                out.append(("days-r", 2, f"Which day is '{yo}'?", en, conf))
    for q, a, d in GREETINGS: out.append(("greetings", d, q, a, SURE))
    for n, m in NAMES: out.append(("names", 3, f"What does the name '{n}' mean?", m, SURE))
    for q, a, d in BORN: out.append(("born", d, q, a, CHECK if "?" in a else SURE))
    for q, a, d in CULTURE: out.append(("culture", d, q, a, SURE))
    for q, a, d in FINISH: out.append(("finish", d, q, a, SURE))
    # drop exact duplicates and any answer the drafter left unfinished
    seen, clean = set(), []
    for t in out:
        if t[2] in seen or t[3].endswith("?"): continue
        seen.add(t[2]); clean.append(t)
    return clean

def base(topic):  # "numbers2-r" -> "numbers": one question per topic in a set
    return topic.split("-")[0].rstrip("23")

def kajue_sets(n=500, max_use=3, seed=20261205):
    rnd = random.Random(seed)
    qs = questions()
    by = {1: [], 2: [], 3: []}
    for i, t in enumerate(qs): by[t[1]].append(i)
    use = [0] * len(qs)
    sets, seen_sets = [], set()
    tries = 0
    while len(sets) < n and tries < 200000:
        tries += 1
        pick = []
        for d in (1, 2, 3):  # easy, medium, harder
            pool = [i for i in by[d] if use[i] < max_use and base(qs[i][0]) not in {base(qs[j][0]) for j in pick}]
            if not pool: break
            low = min(use[i] for i in pool)
            pick.append(rnd.choice([i for i in pool if use[i] == low]))
        if len(pick) < 3: max_use += 1; continue
        key = tuple(sorted(pick))
        if key in seen_sets: continue
        seen_sets.add(key)
        for i in pick: use[i] += 1
        sets.append([qs[i] for i in pick])
    return sets, len(qs)

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, "danrawo-cards-draft.csv")
    sets, nq = kajue_sets()
    head = ["Card ID", "Game", "Question 1", "Answer 1", "Question 2", "Answer 2", "Question 3", "Answer 3", "Confidence", "Checked", "Reviewer notes"]
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(head)
        for i, (q, a, c) in enumerate(P, 1):
            w.writerow([f"P{i:03d}", "Paríẹ̀", q, a, "", "", "", "", c, "", ""])
        for i, s in enumerate(sets, 1):
            conf = CHECK if any(t[4] == CHECK for t in s) else SURE
            w.writerow([f"K{i:03d}", "Kájúẹ̀", s[0][2], s[0][3], s[1][2], s[1][3], s[2][2], s[2][3], conf, "", ""])
    print(f"{len(P)} Paríẹ̀ cards, {len(sets)} Kájúẹ̀ sets from {nq} distinct questions -> {path}")

if __name__ == "__main__":
    main()
