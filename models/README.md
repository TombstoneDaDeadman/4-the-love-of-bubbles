# Founder 3D model

Put the shopkeeper's rigged model here and the game uses it in place of the built-in founder.
If nothing is here, or a file fails to load, the game quietly keeps the built-in founder.

## No animations? That's fine

If `founder.glb` has no animations but has a standard humanoid rig (Tripo and Mixamo rigs both
qualify: bones named Hips, Spine, Head, LeftArm, LeftForeArm, LeftUpLeg, LeftLeg...), the game
poses the rig itself with its own idle, walk, carry, work, reach, wave and cheer motions, and
puts the bubble bottle in her hand. This is how the current `founder.glb` works. Animation
files, if you add them, are used instead.

The current `founder.glb` was converted from Tripo's FBX export (same mesh, rig and texture).

## Files

| File | What it is |
| --- | --- |
| `founder.glb` | **Required.** The rigged model (it can already contain animations). |
| `founder-idle.glb` | Standing idle animation. |
| `founder-walk.glb` | Walk cycle (also used while carrying, unless there is a carry file). |
| `founder-carry.glb` | Optional: walking while holding a box. |
| `founder-work.glb` | Optional: working at a table (stirring, typing, crafting). |
| `founder-reach.glb` | Optional: reaching up to a shelf. |
| `founder-wave.glb` | Optional: a friendly wave (shown on the founder screen). |
| `founder-cheer.glb` | Optional: a short celebration, played once when something good happens. |

Each animation file must be exported from the **same rigged model** as `founder.glb`. The file
name decides which game action it is used for; the clip name inside does not matter.
If `founder.glb` holds several clips, they are matched by name instead (Idle, Walk, Wave...).

Walking travel is removed automatically (the game moves her), so "walk in place" or normal walk
exports both work.

## Tuning (js/data.js, `FOUNDER_MODEL`)

- `yaw`: if she faces away from the camera, set `yaw: Math.PI`.
- `scale`: she is sized to 1.68 m automatically; change this to make her bigger or smaller.
- `enabled: false` turns the model off entirely.
