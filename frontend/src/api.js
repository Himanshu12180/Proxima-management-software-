const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token');
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Kaik khoti thayu');
  return data;
}


export async function uploadFile(path, file) {
  const token = localStorage.getItem('token');
  const form = new FormData();
  form.append('logo', file);
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Upload na thayo');
  return data;
}



export async function sendForm(path, method, formData) {
  const token = localStorage.getItem('token');
  const res = await fetch(BASE + path, {
    method,
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Kaik khoti thayu');
  return data;
}


export async function downloadFile(path, filename) {
  const token = localStorage.getItem('token');
  const res = await fetch(BASE + path, {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
  if (!res.ok) throw new Error('Download na thayo');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}