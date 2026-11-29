# Git attribution

For commits in this repository, use the owner's existing Git identity for both author and committer.

    git config --local user.name "Ahmed MAALOUL"
    git config --local user.email "90285129+ahmedmaaloul@users.noreply.github.com"

Verify both identities with `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT` before committing. Omit assistant co-author and sign-off trailers. Push when Ahmed requests it.
