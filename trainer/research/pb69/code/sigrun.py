from c2 import *
import time
g,tag=sys.argv[1:3]; t=time.time(); S=sig2(g,tag); print(g,tag,round(time.time()-t),"s",{k:int(v[1000:].sum()) for k,v in S.items()},flush=True)
