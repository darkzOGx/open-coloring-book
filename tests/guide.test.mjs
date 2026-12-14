import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makePaper} from '../src/storage.js'
import {GuideCoverage} from '../src/guide.js'
import {Paper,TILE,rgb} from '../src/paint.js'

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
  const original=JSON.parse(readFileSync('art/guide-v1.json'))
  assert.equal(original.length,book.length)
  for(const [i,page] of book.entries()){
    assert.equal(original[i].id,page.id)
    assert.deepEqual(original[i].guide.colors,page.guide.colors)
    assert.ok(page.guide.cells.length>=1.25*original[i].guide.cells.length,page.title)
  }
  for(const [level,num,min,max] of [['Easy',5,23,40],['Medium',7,46,76],['Hard',9,80,132],['Expert',12,145,230]]){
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

test('97% coverage finishes a shape without painting the gaps, and erasing reopens it',()=>{
  const ink=new Uint8Array(TILE*TILE).fill(255)
  ink.fill(0,0,100)
  const paper=new Paper(TILE,TILE,new Uint16Array(ink.length).fill(1),ink)
  const guide={colors:['#cc4422'],cells:[[1,20,0,10]]}
  for(let i=0;i<96;i++)paper.data.set([240,220,210],4*i)
  const coverage=new GuideCoverage(paper,guide)
  assert.equal(coverage.score().percent,96)
  paper.data.set([240,220,210],4*96)
  coverage.update([0])
  assert.equal(coverage.score().complete,true)
  assert.equal(paper.color({x:97,y:0}),'#ffffff')
  paper.data.fill(255,4*96,4*97)
  coverage.update([0])
  assert.equal(coverage.score().remaining[1],1)
  assert.equal(coverage.score().percent,96)
})

test('Every number takes a clipped brush. A mark at each number leaves every area unfinished.',{timeout:240000},async()=>{
  let total=0
  for(const page of book){
    const {id,guide}=page,{colors,cells}=guide
    const source=readFileSync('public/pages/'+id+'.bin')
    const paper=await makePaper(page,source)
    const coverage=new GuideCoverage(paper,guide)
    assert.equal(coverage.score().percent,0)
    const changed=new Set()
    for(const [index,[n,x,y,r]] of cells.entries()){
      assert.ok(r>={Easy:27,Medium:22,Hard:18,Expert:15}[page.level],id)
      assert.equal(paper.region({x,y}),index+1,id)
      assert.equal(paper.color({x,y}),'#ffffff',id)
      const brush={tool:'marker',size:5,guide,number:n}
      assert.equal(paper.begin({x,y},{...brush,number:n%colors.length+1}),false)
      assert.ok(paper.begin({x,y},brush))
      assert.equal(paper.active.target,index+1)
      paper.extend({x:x+4,y,force:.5})
      for(const t of paper.finish())changed.add(t)
      assert.equal(paper.color({x,y}),colors[n-1])
      total++
    }
    coverage.update(changed)
    const partial=coverage.score()
    assert.ok(partial.percent>0&&partial.percent<100)
    assert.equal(partial.finished,0,id)
    const gap=coverage.spot(1)
    assert.equal(paper.region(gap),1)
    assert.equal(paper.color(gap),'#ffffff')
    // Seed the completed state and check the existing decorative accents.
    const pigments=colors.map(rgb)
    const expected=[null,...cells.map(([n])=>pigments[n-1]),...pigments]
    for(let i=0,j=0;i<paper.labels.length;i++,j+=4){
      const col=expected[paper.labels[i]]
      if(paper.labels[i]<=cells.length){
        paper.data[j]=col[0];paper.data[j+1]=col[1];paper.data[j+2]=col[2]
      }else if(!col||col[0]!==paper.data[j]||col[1]!==paper.data[j+1]||col[2]!==paper.data[j+2])throw Error(id+' mismatch at '+i)
    }
    const restored=new GuideCoverage(paper,guide)
    assert.equal(restored.score().percent,100)
    const [n,x,y]=cells.at(-1)
    assert.ok(paper.begin({x,y},{tool:'eraser',size:223,guide}))
    restored.update(paper.finish())
    const erased=restored.score()
    assert.equal(erased.remaining[n],1)
    assert.equal(erased.finished,cells.length-1)
    restored.update(paper.undo())
    assert.equal(restored.score().percent,100)
    restored.update(paper.redo())
    assert.deepEqual(restored.score(),erased)
  }
  console.log(total+' numbered brush targets verified')
})
