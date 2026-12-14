const byId = id => document.getElementById(id)
async function api(path, body) {
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: {'Authorization': 'Bearer ' + byId('token').value, 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.detail || 'Request failed')
  return result
}
function element(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
let busy = false
async function load(path, body) {
  if (busy) return
  busy = true
  byId('status').textContent = 'Working…'
  byId('list').replaceChildren()
  try {
    if (path) await api(path, body)
    for (const task of await api('/tasks')) {
      const card = element('article', '')
      card.append(element('b', task.role + ' · ' + task.status),
        element('pre', task.draft || 'No draft'),
        element('small', task.model + ' · estimated or reserved USD ' + (task.held_nusd / 1e9).toFixed(6)),
        element('p', new Date(task.created * 1000).toLocaleString()))
      if (task.status === 'review') {
        for (const status of ['approved','rejected']) {
          const button = element('button', status === 'approved' ? 'Approve' : 'Reject')
          button.onclick = () => load('/tasks/' + task.id + '/decision', {status})
          card.append(button)
        }
      }
      byId('list').append(card)
    }
    byId('status').textContent = 'Up to date. Approval does not send messages.'
  } catch (error) {
    byId('status').textContent = error.message + ' Reload tasks before retrying.'
  } finally { busy = false }
}
byId('lock').onclick = () => {
  byId('token').value = byId('source').value = ''
  location.replace('/')
}
byId('refresh').onclick = () => load()
byId('run').onclick = () => {
  const role = byId('role').value, text = byId('source').value.trim()
  if (!text) return byId('status').textContent = 'Enter source material.'
  if (role !== 'extract' && !confirm('Send this text to OpenAI for one billable draft?')) return
  load('/tasks', {role, text, id: crypto.randomUUID()})
}
