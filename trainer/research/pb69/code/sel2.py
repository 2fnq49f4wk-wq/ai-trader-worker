from c2 import *
g=sys.argv[1]; R={}
for t in("o2009","dev"): R.update(measure(g,t,list(N2.META)))
pickle.dump(R,open(Q2+"cache/sel_%s.pkl"%g,"wb"))
