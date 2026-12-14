import test from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {DEFAULT_STORYBOARD, StoryboardDirector, mandarinVoices} from '../public/2.5d/js/drivers.js';

test('neural Mandarin is preferred when available', () => {
  const voices = [{lang:'zh-HK',name:'Natural'}, {lang:'zh_CN',name:'Tingting'},
    {lang:'zh-CN',name:'Yunxi Natural'}, {lang:'en-US',name:'Eddy'}];
  assert.deepEqual(mandarinVoices(voices),[voices[2],voices[1]]);
});

test('each recorded cue maps to its subtitle characters, excluding punctuation', () => {
  for(const shot of DEFAULT_STORYBOARD) {
    const clip = new URL('../public/2.5d/assets/voice/'+shot.id+'.mp3',import.meta.url);
    assert.ok(statSync(clip).size > 0);
    const words = shot.cues.map(([start,duration,index,length]) => {
      assert.ok(start >= 0 && duration > 0);
      return shot.text.slice(index,index+length);
    });
    assert.equal(words.join(''),shot.text.replace(/\p{P}/gu,''));
  }
});

test('recording time drives subtitles and the mouth rests in pauses', () => {
  const director = new StoryboardDirector();
  director.active = true;
  director.curShot = DEFAULT_STORYBOARD[0];
  let stopped = false;
  director.recording = {currentTime:1.1,pause(){ stopped = true; }};
  director.isSpeaking = true;
  director.update(.05);
  assert.equal(director.curShot.text[director.curCharIndex],'家');
  director.recording.currentTime = 1.7;
  director.update(.05);
  assert.equal(director.mouthOpenY,0);
  director.stop();
  assert.ok(stopped);
  assert.equal(director.recording,null);
});
