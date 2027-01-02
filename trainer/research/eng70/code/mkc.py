"""hyb66 엔진 원문에서 필요한 자리만 바꿔 eng70.c 를 만든다(치환이 한 번씩만 맞아야 통과)"""
import os
s=open(os.environ["S"]+"/hyb66/code/eng.c").read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a); s=s.replace(a,b)
r("const double*p,double*ret","const u8*kx,const u8*oc,const u8*tie,const double*p,double*ret")
r("int SE=p[10]>0;","int SE=p[10]>0;double BM=p[11],TOL=p[12];int DAY=(int)p[13],MH=(int)p[14];int*AG=calloc(B*N,4),*CD=calloc(B*N,4);")
r("int*h=H+b*N;double s=0;","int*h=H+b*N,*ag=AG+b*N,*cd=CD+b*N;double s=0;for(int i=0;i<N;i++){if(a[i]>0)ag[i]++;else ag[i]=0;if(cd[i]>0)cd[i]--;}")
r("cnt[h[i]==-1?2:3]++;a[i]=0;h[i]=0;}","cnt[h[i]==-1?2:3]++;a[i]=0;h[i]=0;cd[i]=5;}")
r("double band=1-2.*K/nq[y];","double band=1-BM*K/nq[y];")
r("if(a[i]>0&&(Q[i]>=band||(mc&&h[i]>0)))kp[nk++]=i;","if(a[i]>0&&((DAY?!oc[(size_t)y*N+i]:Q[i]>=band)||(mc&&h[i]>0)||kx[(size_t)y*N+i]||ag[i]<MH))kp[nk++]=i;")
r("        int r=0;for(int i=0;i<nq[y]&&r<K&&fr>0;i++)","        for(int i=0;i<nq[y]&&fr>0;i++){int j=O[i];if(tie[(size_t)y*N+j]&&!hs[j]&&buy[(size_t)y*N+j]&&lv[(size_t)t*N+j]){sel[ns++]=j;hs[j]=1;fr--;cnt[1]++;}}\n        int r=0;for(int i=0;i<nq[y]&&r<K&&fr>0;i++)")
r("fabs(tg[i]-a[i])<.15*tg[i])tg[i]=a[i]","fabs(tg[i]-a[i])<TOL*tg[i])tg[i]=a[i]")
r("double tr=0;st=0;for(int i=0;i<N;i++){double d=tg[i]-a[i];tr+=fabs(d);","double tr=0;st=0;for(int i=0;i<N;i++){double d=tg[i]-a[i];tr+=fabs(d);if(a[i]>0&&tg[i]>0)rz[t]+=fabs(d)/eq/B;")
r("double*ret,double*turn,double*cnt","double*ret,double*turn,double*cnt,double*rz")
# 날마다 조금씩(교체일이 아닌 날): 5일 내리 밖인 종목을 하루 최대 2개 팔고 빈 자리를 채운다. 유지 종목은 안 건드린다
r("      } else if(ma&&o_n","""      } else if(DAY&&t-d0>=b){double eq=cash[b];int sel[1024],ns=0;for(int i=0;i<N;i++)eq+=a[i];
        for(int z=0;z<DAY;z++){int vi=-1;for(int i=0;i<N;i++)if(a[i]>0&&oc[(size_t)y*N+i]&&!(mc&&h[i]>0)&&!kx[(size_t)y*N+i]&&ag[i]>=MH&&Q[i]==Q[i]&&lv[(size_t)t*N+i]&&(vi<0||Q[i]<Q[vi]))vi=i;if(vi<0)break;cash[b]+=a[vi]*(1-c);turn[t]+=a[vi]/eq/B;a[vi]=0;h[vi]=0;cd[vi]=1;}
        memset(hs,0,N);for(int i=0;i<N;i++)if(a[i]>0){hs[i]=1;if(Q[i]==Q[i])sel[ns++]=i;else ns=9999;if(ns>=9999)break;}
        if(ns<K){int fr=K-ns,n0=ns;
          if(mb&&o_n)for(int i=0;i<nq[y]&&fr>0;i++){int j=O[i];if(sg[j]&&!hs[j]&&!cd[j]&&lv[(size_t)t*N+j]){sel[ns++]=j;hs[j]=2;fr--;}}
          int r=0;for(int i=0;i<nq[y]&&r<K&&fr>0;i++){int j=O[i];if(!buy[(size_t)y*N+j])continue;r++;if(!hs[j]&&!cd[j]&&lv[(size_t)t*N+j]){sel[ns++]=j;hs[j]=2;fr--;}}
          if(ns>n0){for(int i=1;i<ns;i++){int k=sel[i],z=i;while(z>0&&Q[sel[z-1]]<Q[k]){sel[z]=sel[z-1];z--;}sel[z]=k;}double v[1024],w[1024],z=0,need=0;for(int i=0;i<ns;i++)v[i]=vol[(size_t)y*N+sel[i]];w5(ns,v,w);
            for(int i=0;i<ns;i++){if(U!=0&&o_n&&(sg[sel[i]]||h[sel[i]]>0))w[i]*=1+U;z+=w[i];}for(int i=0;i<ns;i++){w[i]=w[i]/z*ns/K*m*eq*(1-2*c);if(hs[sel[i]]==2)need+=w[i];}
            double f=need>0?cash[b]/(1+c)/need:0;if(f>1)f=1;if(f>0)for(int i=0;i<ns;i++){int j=sel[i];if(hs[j]!=2)continue;double g=w[i]*f;a[j]=g;cash[b]-=g*(1+c);turn[t]+=g/eq/B;e[j]=1;x[j]=xp[j]=1;if(mc&&o_n&&sg[j])h[j]=sg[j];}}}
      } else if(ma&&o_n""")
r("free(hs);","free(hs);free(AG);free(CD);")
open(os.environ["S"]+"/eng70/code/eng70.c","w").write(s)
