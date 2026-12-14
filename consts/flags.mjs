
const env_multi = 'multi'
const env_slingle = 'single'
const env_depurator = 'depurator'

export const envs = [env_multi, env_slingle, env_depurator]

export const flags = [
  { name: "randomize", default: true, required_argument: false , exe_envs : [env_multi, env_slingle]},
  { name: "batch-limit", default: 10, required_argument: true , exe_envs : [env_multi] },
  { name: "depurator", default: '', required_argument: true , exe_envs : [env_multi, env_slingle] },
  { name: "group-limit", default: 100, required_argument: true  , exe_envs : [env_slingle]},
  { name: "exit-after-finish", default: true, required_argument: false  , exe_envs : [env_slingle, env_multi]},
  { name: "imgs-route", default: '', required_argument: true  , exe_envs : [env_slingle, env_multi]},
  { name: "message-name", default: '', required_argument: true  , exe_envs : [env_slingle, env_multi]},
  { name: "global-first", default: true, required_argument: false  , exe_envs : [env_slingle, env_multi]},
  { name: "global-profile-first", default: true, required_argument: false  , exe_envs : [env_depurator]},
];
