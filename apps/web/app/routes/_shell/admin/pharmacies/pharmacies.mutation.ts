import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function approvePharmacy(id: string) {
  return unwrap(await api.admin.profiles.pharmacies({ id }).approve.post());
}

export async function activatePharmacy(id: string) {
  return unwrap(await api.admin.profiles.pharmacies({ id }).activate.post());
}

export async function suspendPharmacy(id: string) {
  return unwrap(await api.admin.profiles.pharmacies({ id }).suspend.post());
}

export async function revokePharmacy(id: string) {
  return unwrap(await api.admin.profiles.pharmacies({ id }).revoke.post());
}
