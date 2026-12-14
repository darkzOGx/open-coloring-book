import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makePaper} from '../src/storage.js'
import {progress} from '../src/guide.js'
import {rgb} from '../src/paint.js'

const book=JSON.parse(readFileSync('art/paintbook.json'))
test('100 distinct guided scenes, ten subjects and four graduated levels',()=>{
  assert.equal(book.length,100)
  const categories=new Set(book.map(s=>s.group))
  assert.equal(categories.size,10)
  for(const key of ['id','sha','title','thumb'])assert.equal(new Set(book.map(s=>s[key])).size,100)
  for(const group of categories){
    const pages=book.filter(s=>s.group===group)
    assert.equal(pages.length,10)
    assert.equal(new Set(pages.map(s=>s.level)).size,4)
  }
  for(const [level,num,min,max] of [['Easy',5,10,22],['Medium',7,23,43],['Hard',9,44,76],['Expert',12,77,144]]){
    const items=book.filter(s=>s.level===level)
    assert.equal(items.length,25)
    for(const {guide:{colors,cells},title} of items){
      assert.ok(cells.length>=min&&cells.length<=max,title)
      assert.equal(colors.length,num)
      assert.equal(new Set(colors).size,num)
      assert.equal(new Set(cells.map(c=>c[0])).size,num)
      for(const color of colors)assert.match(color,/^#[a-f0-9]{6}$/)
    }
  }
})

test('Each number fills one shape. Every page can finish, undo and finish again.',{timeout:240000},async()=>{
  let total=0
  for(const page of book){
    const {id,guide}=page,{colors,cells}=guide
    const source=readFileSync('public/pages/'+id+'.bin')
    const paper=await makePaper(page,source)
    const original=progress(paper,guide)
    assert.equal(original.percent,0)
    assert.equal(original.filled,0)
    let score=original
    while(score.selected){
      const n=score.selected
      const index=cells.findIndex(([number],i)=>number===n&&score.todo[i])
      assert.ok(index>=0,id)
      const [,x,y,r]=cells[index]
      assert.ok(r>=10,id)
      assert.equal(paper.region({x,y}),index+1,id)
      assert.equal(paper.color({x,y}),'#ffffff',id)
      assert.ok(paper.begin({x,y},{tool:'fill',locked:true,color:colors[n-1]}))
      assert.equal(paper.active.target,index+1)
      assert.ok(paper.finish().length)
      const next=progress(paper,guide,n)
      assert.equal(next.filled,score.filled+1,id)
      assert.ok(next.percent>0&&(next.percent===100)===(next.filled===cells.length))
      assert.equal(next.remaining[n],score.remaining[n]-1)
      if(next.remaining[n])assert.equal(next.selected,n)
      score=next;total++
    }
    assert.equal(score.percent,100,id)
    const pigments=colors.map(rgb)
    const expected=[null,...cells.map(([n])=>pigments[n-1]),...pigments]
    // Even accents too small to accept numbers must match the finished art.
    for(let i=0,j=0;i<paper.labels.length;i++,j+=4){
      const col=expected[paper.labels[i]]
      if(!col||col[0]!==paper.data[j]||col[1]!==paper.data[j+1]||col[2]!==paper.data[j+2])throw Error(id+' mismatch at '+i)
    }
    paper.undo()
    const undone=progress(paper,guide,0)
    assert.ok(undone.selected&&undone.filled===cells.length-1)
    paper.redo()
    assert.equal(progress(paper,guide,undone.selected).percent,100)
  }
  console.log(total+' guided fills verified')
})
