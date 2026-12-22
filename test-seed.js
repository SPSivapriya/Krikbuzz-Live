// Test process only. A fixed delivery stream makes the loop boundary reproducible.
let i=0
Math.random=()=>[.31,.54,.66,.72,.9,.94,.25,.05,.3,.64,.83,.37,.21,.4][i++%14]
