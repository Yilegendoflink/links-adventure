import { defineConfig } from 'vite';
export default defineConfig(({mode})=>{
  const classic=mode==='classic';
  const outDir=classic?'dist/classic':mode==='pages'?'dist-pages':'dist';
  return {
    base:'./',
    publicDir:classic?false:'public',
    build:{
      outDir,
      license:true,
      rolldownOptions:{
        input:classic?'classic.html':{game:'index.html',palace:'palace.html',palaceMap:'palace-map.html'},
        output:classic?undefined:{
          codeSplitting:{
            groups:[{name:'three',test:/node_modules[\\/]three[\\/]/}],
          },
        },
      },
    },
    server:{host:'127.0.0.1',port:4177,strictPort:true},
    preview:{host:'127.0.0.1',port:4176,strictPort:true}
  };
});
