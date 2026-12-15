import { getServiceRoleClient } from "../../admin/lib/server";
import { createResumeService } from "./service";

export async function loadActiveResume() {
  try {
    return await createResumeService(getServiceRoleClient()).current();
  } catch {
    return null;
  }
}
