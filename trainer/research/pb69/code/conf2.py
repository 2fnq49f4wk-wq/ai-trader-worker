from c2 import *
g=sys.argv[1]; fp=Q2+"cache/c16_%s.pkl"%g
if os.path.exists(fp): raise SystemExit("이미 열었다")
pickle.dump(measure(g,"o2016",json.load(open(Q2+"cache/open16.json"))),open(fp,"wb"))
