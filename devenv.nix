# Everything comes from the shared base in platform-kit (hooks, treefmt, actionlint, zizmor).
# ImageMagick for diagrams/render.sh (Chrome or Chromium comes from the system).
{ pkgs, ... }:
{
  packages = [ pkgs.imagemagick ];
}
