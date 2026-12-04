// Every server call the Houseplants pages make, in one place, so URLs and error
// handling live together. Each function returns the parsed JSON, or throws an
// Error carrying the server's message (pages show it or alert() it).

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `${method} ${path} failed (${res.status})`)
  return data
}

export const getPlants = () => request('GET', '/plants')
export const createPlant = plant => request('POST', '/plants', plant)
export const updatePlant = (id, plant) => request('PUT', `/plants/${id}`, plant)
export const deletePlant = id => request('DELETE', `/plants/${id}`)
export const getProfiles = () => request('GET', '/profiles')
export const createProfile = profile => request('POST', '/profiles', profile)
export const updateProfile = (id, profile) => request('PUT', `/profiles/${id}`, profile)
export const deleteProfile = id => request('DELETE', `/profiles/${id}`)
export const getHubs = () => request('GET', '/hubs')
export const updateHub = (id, hub) => request('PUT', `/hubs/${id}`, hub)
export const deleteHub = id => request('DELETE', `/hubs/${id}`)
export const updateSensor = (id, changes) => request('PUT', `/sensors/${id}`, changes)
export const calibrateSensor = (id, point) => request('POST', `/sensors/${id}/calibrate`, { point })
// Live probe mode: the hub streams every ~2 s for `minutes` (0 stops it)
export const startLive = (hubId, minutes) => request('POST', `/hubs/${hubId}/live`, { minutes })
export const getLive = hubId => request('GET', `/hubs/${hubId}/live`)
export const getPlantReadings = (id, days) => request('GET', `/plants/${id}/readings?days=${days}`)
// Care log: { type: 'watered' | 'repotted' | ..., note?, ts? }
export const addCareEvent = (plantId, event) => request('POST', `/plants/${plantId}/events`, event)
export const deleteCareEvent = id => request('DELETE', `/events/${id}`)
export const getCycles = plantId => request('GET', `/plants/${plantId}/cycles`)
export const getEnvironment = (plantId, days = 90) => request('GET', `/plants/${plantId}/environment?days=${days}`)
export const getCareLog = plantId => request('GET', `/plants/${plantId}/events`)
export const getProbe = (sensorId, hours = 24) => request('GET', `/sensors/${sensorId}/probe?hours=${hours}`)
