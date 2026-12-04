import { workPreferencesApi } from "../../../api/work-preferences.api";
import { questionnaires } from "../../reviews/workerRole";

export async function loadPrimaryQuestions() {
  const role = await workPreferencesApi.get();
  return {
    role,
    forms: role ? await questionnaires.open(role.taxonomy_role_id) : [],
  };
}
