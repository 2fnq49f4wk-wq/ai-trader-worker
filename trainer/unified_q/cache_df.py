import sys, os, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import train_unified as tu
df, meta = tu.build(fetch=False)
df.to_pickle("df.pkl"); pickle.dump({"V2": sorted(tu.V2_FEATS), "meta": meta}, open("df_meta.pkl", "wb"))
print(df.shape, meta)
