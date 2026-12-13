// Standalone Java host reference, not Atto guest execution or an adopted GC ABI.
import java.security.MessageDigest;
import java.util.HexFormat;

public final class ActorCycleDecisionReference {
    private static final int N=3, ALL=7;
    private static int trial(int[] edges,int roots,int pins,int candidate) {
        int[] residual=new int[N];
        for(int i=0;i<N;i++) {
            int bit=1<<i;
            if((roots&bit)!=0) residual[i]++;
            if((pins&bit)!=0) residual[i]++;
            for(int e:edges) if((e&bit)!=0) residual[i]++;
        }
        for(int i=0;i<N;i++) if((candidate&(1<<i))!=0)
            for(int j=0;j<N;j++) if((candidate&edges[i]&(1<<j))!=0) {
                if(residual[j]<=0) throw new AssertionError("negative residual");
                residual[j]--;
            }
        int marked=0;
        int[] work=new int[N]; int n=0;
        for(int i=0;i<N;i++) if(residual[i]>0&&(candidate&(1<<i))!=0) {marked|=1<<i;work[n++]=i;}
        while(n>0) {
            int fresh=edges[work[--n]]&candidate&~marked;
            marked|=fresh;
            for(int j=0;j<N;j++) if((fresh&(1<<j))!=0) work[n++]=j;
        }
        return candidate&~marked;
    }
    public static void main(String[] args) throws Exception {
        var digest=MessageDigest.getInstance("SHA-256"); int cases=0;
        for(int enc=0;enc<512;enc++) {
            int[] edges={enc&ALL,(enc>>3)&ALL,(enc>>6)&ALL};
            for(int r=0;r<=ALL;r++) for(int p=0;p<=ALL;p++) for(int c=0;c<=ALL;c++) {
                int dead=trial(edges,r,p,c);
                if((dead&~c)!=0||(dead&(r|p))!=0) throw new AssertionError("invalid dead set");
                digest.update((byte)dead);cases++;
            }
        }
        System.out.println("HOST_REFERENCE_ONLY cases="+cases+" sha256="+HexFormat.of().formatHex(digest.digest()));
    }
}
