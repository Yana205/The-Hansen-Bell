# Asset pipeline (images/ -> assets/)

Python 3.9+ with `pip install pillow numpy scipy "rembg[cpu]"`. Run from this folder, in order.
Background removal uses rembg's `isnet-anime` model (downloads ~170 MB on first run; set `U2NET_HOME` to choose where).

1. `1_crop_sheets.py`: slices Miriam's 4-panel strip and the Lorenz sheet into `crops/`
2. `2_cut_sheets.py`: removes their backgrounds into `cut/`
3. `3_finish_sprites.py`: cleans up (pillar, screentone burst), softens edges cut by panel frames, writes `assets/chars/` (then Lorenz files were renamed: smile→talk, cold→intense, shadow→profile; tender became `cg/cg-lorenz-rattled.jpg`)
4. `4_process_assets.py`: background portrait crops + sky/glow/star layers, every CG, the Lev sprites, Miriam's wistful
5. `5_fix_masks.py`: drops stray specks from sprites, gives the blue courtyard the warm sky mask (same pixels), gate sky
6. `6_fix_gate_sky.py`: tighter gate sky mask (excludes the building)

Crop centers (pixels in the 1024 px source): courtyard x=650 (warm and blue share it), corridor x=470 (far doorway), gate x=470.
