{
  inputs = {
    nixpkgs.url = "https://channels.nixos.org/nixos-unstable/nixexprs.tar.zst";

    flake-parts = {
      url = "github:hercules-ci/flake-parts";
      inputs.nixpkgs-lib.follows = "nixpkgs";
    };

    template-nix = {
      url = "github:Malix-Labs/Template-Nix";
      inputs = {
        nixpkgs.follows = "nixpkgs";
        flake-parts.follows = "flake-parts";
      };
    };
  };

  nixConfig = {
    extra-experimental-features = [
      "nix-command"
      "flakes"
      "pipe-operators"
    ];
    lint-url-literals = "warn";
    log-lines = 50;
  };

  outputs =
    inputs@{
      flake-parts,
      template-nix,
      ...
    }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      imports = [ template-nix.flakeModules.default ];

      perSystem =
        { pkgs, ... }:
        let
          mkDeploy =
            {
              name,
              script,
              smokeCheck,
            }:
            pkgs.writeShellApplication {
              inherit name;
              runtimeInputs = with pkgs; [
                bun
                nodejs
                curl
              ];
              text = ''
                export CLOUDFLARE_ACCOUNT_ID="''${CLOUDFLARE_ACCOUNT_ID:-1a171a3b7118ba20b4a054618a0bec0c}"
                bun install --frozen-lockfile
                bun run ${script}
                ${smokeCheck}
              '';
            };

          mkBunHook = script: {
            enable = true;
            name = "bun ${script}";
            package = pkgs.bun;
            entry = "${pkgs.writeShellScript "pre-commit-${script}" ''
              if [ -d node_modules ]; then
                export PATH="${
                  pkgs.lib.makeBinPath (
                    with pkgs;
                    [
                      bun
                      nodejs
                    ]
                  )
                }:$PATH"
                exec bun run ${script}
              fi
            ''}";
            pass_filenames = false;
          };
        in
        {
          templateNix.devShell.packages = with pkgs; [
            bun
            nodejs
          ];

          packages = {
            deploy = mkDeploy {
              name = "deploy";
              script = "deploy";
              smokeCheck = ''
                agent="essor-deploy-check/1.0 (+https://github.com/Essor-Systems/Wesbite)"
                home=$(curl -sS -A "$agent" -o /dev/null -w '%{http_code} %{redirect_url}' https://essorsystems.com/)
                echo "home answered ''${home%% *}"
                [[ "$home" == "302 https://essorsystems.com/reconciliation" ]]
                reconciliation=$(curl -sS -A "$agent" -o /dev/null -w '%{http_code}' https://essorsystems.com/reconciliation)
                echo "reconciliation answered $reconciliation"
                test "$reconciliation" = 200
                admin=$(curl -sS -A "$agent" -o /dev/null -w '%{http_code} %{redirect_url}' https://essorsystems.com/admin)
                echo "admin answered ''${admin%% *}"
                [[ "$admin" == "302 https://essorsystems.cloudflareaccess.com/cdn-cgi/access/login/"* ]]
              '';
            };
            deploy-preview = mkDeploy {
              name = "deploy-preview";
              script = "deploy:preview";
              smokeCheck = ''
                preview=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' https://wesbite-preview.essorsystems.workers.dev/)
                echo "preview answered ''${preview%% *}"
                [[ "$preview" == "302 https://essorsystems.cloudflareaccess.com/cdn-cgi/access/login/"* ]]
              '';
            };
          };

          pre-commit.settings.hooks = {
            editorconfig-checker.excludes = [
              "^src/worker-configuration\\.d\\.ts$"
              "^src/ui/AnimatedCounter\\.tsx$"
              "^src/shared/contact\\.ts$"
            ];
            bun-fmt = mkBunHook "fmt";
            bun-lint = mkBunHook "lint";
            bun-check = mkBunHook "check";
          };
        };
    };
}
