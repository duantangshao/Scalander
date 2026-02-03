// picker.js - iOS style time picker

function _pickerItems(col){
  return Array.from(col.querySelectorAll('.picker-item'));
}

function _pickerClosestItem(col){
  const items = _pickerItems(col);
  if(!items.length) return null;

  const colRect = col.getBoundingClientRect();
  const centerY = colRect.top + (col.clientHeight / 2);

  let best = items[0];
  let bestDist = Infinity;
  for(const it of items){
    const r = it.getBoundingClientRect();
    const itCenter = r.top + (r.height / 2);
    const d = Math.abs(itCenter - centerY);
    if(d < bestDist){
      bestDist = d;
      best = it;
    }
  }
  return best;
}

function _pickerValue(col){
  const it = _pickerClosestItem(col);
  if(!it) return 0;
  const v = Number(it.dataset.val);
  return Number.isFinite(v) ? v : 0;
}

function _pickerSyncActive(col){
  const it = _pickerClosestItem(col);
  const items = _pickerItems(col);
  items.forEach(x => x.classList.toggle('active', x === it));
}

function _pickerScrollToValue(col, val){
  const items = _pickerItems(col);
  const it = items.find(x => Number(x.dataset.val) === Number(val));
  if(!it) return;

  // Align item's visual center to column's visual center.
  const target = it.offsetTop + (it.offsetHeight / 2) - (col.clientHeight / 2);
  col.scrollTop = Math.max(0, target);
}

window.initTimePickerDOM = function initTimePickerDOM() {
  const colH = document.getElementById('colHour');
  const colM = document.getElementById('colMin');
  if (!colH || !colM) return;

  function buildColumn(col, count){
    // Measure item height using a temporary item.
    col.innerHTML = '';
    const tmp = document.createElement('div');
    tmp.className = 'picker-item';
    tmp.innerText = '00';
    col.appendChild(tmp);
    const itemH = tmp.offsetHeight || 36;
    col.removeChild(tmp);

    // Need enough spacers so the first/last real item can align to the visual center.
    const pad = Math.max(0, (col.clientHeight / 2) - (itemH / 2));
    // scroll-padding helps scroll-snap keep the centered item consistent even at the ends.
    col.style.scrollPaddingTop = pad + 'px';
    col.style.scrollPaddingBottom = pad + 'px';
    // Spacers provide extra scroll range so 00 / 23 (or 00 / 59) can still be centered.
    const spacerCount = Math.max(3, Math.ceil(pad / itemH) + 1);

    for(let i=0;i<spacerCount;i++){
      const sp = document.createElement('div');
      sp.className = 'picker-spacer';
      sp.style.height = itemH + 'px';
      col.appendChild(sp);
    }
    for(let i=0;i<count;i++){
      const div = document.createElement('div');
      div.className = 'picker-item';
      div.innerText = String(i).padStart(2,'0');
      div.dataset.val = i;
      col.appendChild(div);
    }
    for(let i=0;i<spacerCount;i++){
      const sp = document.createElement('div');
      sp.className = 'picker-spacer';
      sp.style.height = itemH + 'px';
      col.appendChild(sp);
    }
  }

  buildColumn(colH, 24);
  buildColumn(colM, 60);

  [colH, colM].forEach(col => {
    let raf = 0;
    col.addEventListener('scroll', () => {
      if(raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => _pickerSyncActive(col));
    }, { passive:true });
  });
};

window.openTimePicker = function openTimePicker(inputId, btnId) {
  if (document.getElementById('chkAllDay')?.checked) return;

  window.pickerTargetInput = inputId;
  window.pickerTargetBtn = btnId;
  const currentVal = document.getElementById(inputId).value || '09:00';
  const [h, m] = currentVal.split(':').map(Number);

  const overlay = document.getElementById('timePickerOverlay');
  overlay.style.display = 'flex';

  setTimeout(() => {
    const colHour = document.getElementById('colHour');
    const colMin  = document.getElementById('colMin');
    if(!colHour || !colMin) return;

    _pickerScrollToValue(colHour, h);
    _pickerScrollToValue(colMin, m);

    _pickerSyncActive(colHour);
    _pickerSyncActive(colMin);
  }, 10);
};

window.closeTimePicker = function closeTimePicker(save) {
  if(save && window.pickerTargetInput) {
    const colH = document.getElementById('colHour');
    const colM = document.getElementById('colMin');

    let h = _pickerValue(colH);
    let m = _pickerValue(colM);

    h = Math.min(23, Math.max(0, h));
    m = Math.min(59, Math.max(0, m));

    const timeStr = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
    document.getElementById(window.pickerTargetInput).value = timeStr;
    document.getElementById(window.pickerTargetBtn).innerText = timeStr;

    if(window.pickerTargetInput === 'inpStart') {
      const endInp = document.getElementById('inpEnd');
      const endBtn = document.getElementById('btnEndDisp');

      let nextH = h + 1;
      if(nextH > 23) nextH = 0;
      const endStr = `${String(nextH).padStart(2,'0')}:${String(m).padStart(2,'0')}`;

      endInp.value = endStr;
      endBtn.innerText = endStr;
    }
  }
  document.getElementById('timePickerOverlay').style.display = 'none';
  window.pickerTargetInput = null;
  window.pickerTargetBtn = null;
};


// ===== iOS Date Picker (calendar grid) =====
window.datePickerState = { y:0, m:0, selected:'', inputId:'', btnId:'' };

function dpFmtLabel(dStr){
  if(!dStr) return '--/--';
  const [y,m,d] = dStr.split('-').map(Number);
  return `${m}/${d}`;
}
function dpIsToday(dStr){
  return dStr === window.fmtLocal(new Date());
}
function dpBuildGrid(){
  const st = window.datePickerState;
  const grid = document.getElementById('datePickerGrid');
  const label = document.getElementById('datePickerMonthLabel');
  if(!grid || !label) return;
  grid.innerHTML = '';
  label.textContent = `${st.y}年 ${st.m+1}月`;

  const first = new Date(st.y, st.m, 1).getDay();
  const daysInMonth = new Date(st.y, st.m+1, 0).getDate();

  // previous month days to fill
  const prevDays = new Date(st.y, st.m, 0).getDate();
  const cells = [];
  for(let i=0;i<first;i++){
    const d = prevDays-first+i+1;
    const dt = new Date(st.y, st.m-1, d);
    cells.push({dt, other:true});
  }
  for(let d=1; d<=daysInMonth; d++){
    cells.push({dt:new Date(st.y, st.m, d), other:false});
  }
  while(cells.length<42){
    const dt = new Date(st.y, st.m, daysInMonth + (cells.length-(first+daysInMonth))+1);
    cells.push({dt, other:true});
  }

  cells.forEach(({dt, other})=>{
    const dStr = window.fmtLocal(dt);
    const btn = document.createElement('button');
    btn.type='button';
    btn.className = 'dp-day' + (other?' other':'') + (dStr===st.selected?' sel':'') + (dpIsToday(dStr)?' today':'');
    btn.textContent = String(dt.getDate());
    btn.onclick = () => {
      st.selected = dStr;
      // update selection UI
      document.querySelectorAll('#datePickerGrid .dp-day.sel').forEach(x=>x.classList.remove('sel'));
      btn.classList.add('sel');
    };
    grid.appendChild(btn);
  });
}

window.openDatePicker = function openDatePicker(inputId, btnId) {
  window.pickerTargetInput = inputId;
  window.pickerTargetBtn = btnId;
  const inp = document.getElementById(inputId);
  const cur = inp?.value || window.fmtLocal(new Date());
  const [y,m] = cur.split('-').map(Number);
  window.datePickerState = { y, m:m-1, selected:cur, inputId, btnId };

  const overlay = document.getElementById('datePickerModal');
  if(overlay) overlay.style.display='flex';
  dpBuildGrid();
};

window.closeDatePicker = function closeDatePicker(){
  const overlay = document.getElementById('datePickerModal');
  if(overlay) overlay.style.display='none';
};

window.datePickerPrevMonth = function datePickerPrevMonth(){
  const st = window.datePickerState;
  st.m -= 1;
  if(st.m<0){ st.m=11; st.y-=1; }
  dpBuildGrid();
};

window.datePickerNextMonth = function datePickerNextMonth(){
  const st = window.datePickerState;
  st.m += 1;
  if(st.m>11){ st.m=0; st.y+=1; }
  dpBuildGrid();
};

window.confirmDatePicker = function confirmDatePicker(){
  const st = window.datePickerState;
  const inp = document.getElementById(st.inputId);
  const btn = document.getElementById(st.btnId);
  if(inp) inp.value = st.selected;
  if(btn) btn.textContent = dpFmtLabel(st.selected);
  window.closeDatePicker();

  // If picking start/end dates, keep start<=end by swapping if needed
  const sd = document.getElementById('inpStartDate');
  const ed = document.getElementById('inpEndDate');
  if(sd && ed && sd.value && ed.value && ed.value < sd.value){
    const tmp = sd.value; sd.value = ed.value; ed.value = tmp;
    const b1=document.getElementById('btnStartDate'); const b2=document.getElementById('btnEndDate');
    if(b1) b1.textContent = dpFmtLabel(sd.value);
    if(b2) b2.textContent = dpFmtLabel(ed.value);
  }
};